import { clamp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { Point } from '../../../ids';
import { SITE } from '../../../model/layout';
import {
  AREAS,
  HALLS,
  ROADS,
  SHIPS,
  SOOT,
  TANKS,
  WARPS,
  footprintAt,
  highwayZ,
  warpAt,
} from './plan';
import type { GroundId } from './plan';

export type PaintId = GroundId | 'detail';

export interface PaintJob {
  readonly id: PaintId;
  readonly size: number;
  readonly ground: string;
  readonly sea: string;
  readonly sun: Point;
  readonly shade: number;
}

export interface Painted {
  readonly id: PaintId;
  readonly pixels: Uint8Array;
}

type Rgb = Float64Array;
type Cover = (x: number, z: number, soft: number) => number;

interface Caster {
  box: readonly [x0: number, x1: number, z0: number, z1: number];
  cover: Cover;
}

const CHANNELS = 4;
const BYTE = 255;
const BAND_ROWS = 8;
const GRID = 256;
const MASK = GRID - 1;
const OCTAVE_SHIFT = 37;
const HASH = {
  seed: 0x9e3779b9,
  a: 0x85ebca6b,
  b: 0xc2b2ae35,
  shiftA: 13,
  shiftB: 16,
  range: 2 ** 32,
};

const TONES = {
  sand: '#d6c49c',
  wet: '#978a71',
  flat: '#bdb29a',
  pool: '#4c5e63',
  marsh: '#5f6440',
  shallow: '#4a8a86',
  foam: '#eceee8',
  concrete: '#bdb8ad',
  old: '#a29c91',
  gravel: '#a99d87',
  asphalt: '#3c3b38',
  shoulder: '#8e8679',
  soot: '#2b2826',
  river: '#5a6650',
  lagoon: '#538079',
  hull: '#d8d8d2',
  green: '#4f5f38',
  brush: '#4a5133',
  urban: '#8a8780',
  line: '#e8e4d8',
  stripe: '#d4ae48',
} as const;

const FIELD_TONES = ['#6c7642', '#7d6a4b', '#a29169', '#55633a', '#8e8a5c', '#9a7f58'] as const;

type Palette = Record<keyof typeof TONES | 'scrub' | 'sea' | 'deep', Rgb> & {
  fields: readonly Rgb[];
};

const LAND = {
  coarse: 1100,
  fine: 150,
  brush: [0.46, 0.34],
  marsh: [0.5, 0.64],
  flat: [0.56, 0.66],
  flatFine: [0.42, 0.55],
  pool: [0.38, 0.3],
  poolFine: [0.44, 0.34],
} as const;
const FARM = {
  start: -5500,
  fade: 3000,
  angle: 0.14,
  width: 420,
  depth: 260,
  lane: 5,
  fallow: [0.6, 0.7],
  laneShare: 0.6,
} as const;
const TOWN = { x: -34000, z: 5000, radius: 7000, edge: 2500, share: 0.85 } as const;
const MARK = { inset: 3, stripe: 0.22, centre: 0.12, dash: 12, gap: 0.5 } as const;
const SHORE = {
  toe: SITE.dunes[1],
  dune: SITE.dunes[1] - SITE.dunes[0],
  beach: 60,
  wet: [25, 55],
  wobble: 20,
  spread: 0.012,
  wave: 2600,
} as const;
const SEA = {
  shallow: 600,
  deep: [2500, 30000],
  darken: 0.55,
  foamWater: 0.3,
  breakup: 60,
} as const;
const SURF: readonly (readonly [at: number, half: number])[] = [
  [4, 6],
  [45, 4],
  [95, 5],
  [160, 4],
];
const LAGOON = {
  start: -3600,
  reach: 1400,
  wave: 4000,
  island: 1100,
  wobble: 300,
  wobbleWave: 1800,
  west: -12000,
  westReach: 5000,
  westWave: 9000,
  soft: 20,
  depth: 1500,
  isles: [0.62, 0.57],
  isleWave: 1500,
  fringe: 160,
} as const;
const RIVER = {
  z: 3900,
  swing: 420,
  wave: 1300,
  wiggle: 160,
  wiggleWave: 430,
  phase: 1.3,
  half: 35,
  mouth: 70,
  widen: 2000,
  bank: 55,
  bankSoft: 40,
} as const;
const ROAD = { asphalt: 4.5, shoulder: 6.5 } as const;
const SLAB = { size: 9, low: 0.94, spread: 0.1 } as const;
const SOOT_LOOK = { reach: 4, streak: 0.35, streakReach: 1.6, rays: 6, ringWave: 40 } as const;
const SHIP_LOOK = {
  reach: 3000,
  beam: 0.15,
  wakeFade: 900,
  trailFade: 500,
  arm: 0.3,
  armHalf: 4,
  armGrow: 0.01,
  trailGrow: 0.03,
  trailShare: 0.7,
  armShare: 0.8,
  foam: 0.6,
} as const;
const SHADOW = { soft: 0.8, hallSoft: 1.5, sphereReach: 0.5, sphereRadius: 0.85 } as const;
const DETAIL = {
  swell: 4,
  swellOctaves: 4,
  slope: 0.15,
  grain: 32,
  grainOctaves: 3,
  blotch: 4,
  blotchOctaves: 3,
  blotchShift: 9,
} as const;

const LATTICE = Float32Array.from({ length: GRID * GRID }, (_, index) => hashIndex(index));
const tone = new Float64Array(CHANNELS);
const BLACK: Rgb = new Float64Array(3);
const scratch = new Float64Array(3);

function hashIndex(index: number): number {
  let value = Math.imul(index ^ HASH.seed, HASH.a);
  value = Math.imul(value ^ (value >>> HASH.shiftA), HASH.b);
  return ((value ^ (value >>> HASH.shiftB)) >>> 0) / HASH.range;
}

export function noise(x: number, y: number, mask = MASK): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const x0 = ix & mask;
  const x1 = (ix + 1) & mask;
  const y0 = (iy & mask) * GRID;
  const y1 = ((iy + 1) & mask) * GRID;
  const a = LATTICE[y0 + x0];
  const b = LATTICE[y0 + x1];
  const c = LATTICE[y1 + x0];
  const d = LATTICE[y1 + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, octaves: number, mask = MASK): number {
  let total = 0;
  let weight = 1;
  let norm = 0;
  let cells = mask;
  for (let octave = 0, px = x, py = y; octave < octaves; octave += 1) {
    total += weight * noise(px, py, cells);
    norm += weight;
    weight /= 2;
    px = px * 2 + OCTAVE_SHIFT;
    py = py * 2 + OCTAVE_SHIFT;
    cells = Math.min(cells * 2 + 1, MASK);
  }
  return total / norm;
}

export function band(distance: number, half: number, soft: number): number {
  return clamp(Math.min(half + soft / 2 - distance, 2 * half) / soft, 0, 1);
}

function rgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return Float64Array.of((value >> 16) / BYTE, ((value >> 8) & BYTE) / BYTE, (value & BYTE) / BYTE);
}

function paletteOf(job: PaintJob): Palette {
  const tones = Object.entries(TONES).map(([key, hex]) => [key, rgb(hex)]);
  const sea = rgb(job.sea);
  const deep = mixRgb(sea, BLACK, 1 - SEA.darken);
  const fields = FIELD_TONES.map(rgb);
  return { ...Object.fromEntries(tones), scrub: rgb(job.ground), sea, deep, fields } as Palette;
}

function ramp(value: number, range: readonly [number, number]): number {
  return smoothstep(value, range[0], range[1]);
}

function mixRgb(from: Rgb, to: Rgb, share: number, into = new Float64Array(3)): Rgb {
  for (let k = 0; k < 3; k += 1) into[k] = from[k] + (to[k] - from[k]) * share;
  return into;
}

function setTone(colour: Rgb, factor: number, water: number): void {
  for (let k = 0; k < 3; k += 1) tone[k] = colour[k] * factor;
  tone[3] = water;
}

function blend(colour: Rgb, share: number, water: number): void {
  if (share <= 0) return;
  for (let k = 0; k < 3; k += 1) tone[k] += (colour[k] - tone[k]) * share;
  tone[3] += (water - tone[3]) * share;
}

function shoreAt(z: number): number {
  const wobble = SHORE.wobble + Math.abs(z) * SHORE.spread;
  return SHORE.toe + wobble * (fbm(z / SHORE.wave, 3.3, 3) * 2 - 1);
}

function riverAt(x: number): number {
  const { z, swing, wave, wiggle, wiggleWave, phase } = RIVER;
  return z + swing * Math.sin(x / wave) + wiggle * Math.sin(x / wiggleWave + phase);
}

function land(x: number, z: number, palette: Palette): number {
  const coarse = fbm(x / LAND.coarse, z / LAND.coarse, 4);
  const fine = fbm(x / LAND.fine + OCTAVE_SHIFT, z / LAND.fine, 3);
  setTone(palette.scrub, 0.78 + 0.4 * fine, 0);
  blend(palette.brush, ramp(coarse, LAND.brush) * 0.7, 0);
  blend(palette.marsh, ramp(fine, LAND.marsh) * 0.65, 0);
  blend(palette.flat, ramp(coarse, LAND.flat) * ramp(fine, LAND.flatFine), 0);
  blend(palette.pool, ramp(coarse, LAND.pool) * ramp(fine, LAND.poolFine), 0.85);
  return fine;
}

function farmland(x: number, z: number, soft: number, palette: Palette): void {
  const coarse = noise(x / LAND.coarse, z / LAND.coarse);
  const fallow = 1 - ramp(coarse, FARM.fallow);
  const share = smoothstep(x, FARM.start, FARM.start - FARM.fade) * fallow * (1 - tone[3]);
  if (share <= 0) return;
  const cos = Math.cos(FARM.angle);
  const sin = Math.sin(FARM.angle);
  const across = (x * cos - z * sin) / FARM.width;
  const along = (x * sin + z * cos) / FARM.depth;
  const cellX = Math.floor(across);
  const cellZ = Math.floor(along);
  const pick = hashIndex((cellX & MASK) * GRID + (cellZ & MASK));
  blend(palette.fields[Math.floor(pick * palette.fields.length)], share, 0);
  const edgeX = Math.min(across - cellX, 1 + cellX - across) * FARM.width;
  const edgeZ = Math.min(along - cellZ, 1 + cellZ - along) * FARM.depth;
  blend(palette.brush, band(Math.min(edgeX, edgeZ), FARM.lane, soft) * share * FARM.laneShare, 0);
  const town = smoothstep(Math.hypot(x - TOWN.x, z - TOWN.z), TOWN.radius, TOWN.radius - TOWN.edge);
  blend(palette.urban, town * TOWN.share * (0.6 + 0.4 * coarse), 0);
}

function lagoon(x: number, z: number, soft: number, edge: number, shore: number, palette: Palette) {
  const east = shore - LAGOON.island + LAGOON.wobble * (noise(z / LAGOON.wobbleWave, 4.2) * 2 - 1);
  const west = LAGOON.west - LAGOON.westReach * fbm(z / LAGOON.westWave, 2.7, 3);
  const inside = Math.min(edge - z, east - x, x - west);
  if (inside < -LAGOON.fringe) return;
  const isle = fbm(x / LAGOON.isleWave, z / LAGOON.isleWave, 3);
  const water = clamp(inside / Math.max(soft, LAGOON.soft), 0, 1) * ramp(isle, LAGOON.isles);
  blend(palette.flat, clamp(1 + inside / LAGOON.fringe, 0, 1) * 0.6, 0.2);
  blend(mixRgb(palette.lagoon, palette.sea, clamp(inside / LAGOON.depth, 0, 1), scratch), water, 1);
}

function shoreline(u: number, fine: number, palette: Palette): void {
  const dune = smoothstep(u, -SHORE.dune - 30, -SHORE.dune + 20);
  const growth = smoothstep(fine, 0.5, 0.62) * (1 - smoothstep(u, -30, 0));
  blend(palette.sand, dune * (1 - 0.65 * growth), 0);
  blend(palette.wet, ramp(u, SHORE.wet), 0.3);
}

function river(
  x: number,
  z: number,
  soft: number,
  centre: number,
  shore: number,
  palette: Palette,
) {
  if (x > shore + SHORE.beach) return;
  const half = RIVER.half + RIVER.mouth * smoothstep(x, shore - RIVER.widen, shore);
  const gap = Math.abs(z - centre);
  if (gap > half + RIVER.bank + RIVER.bankSoft + soft) return;
  blend(palette.green, band(gap, half + RIVER.bank, RIVER.bankSoft + soft) * 0.6, 0);
  blend(palette.river, band(gap, half, soft), 1);
}

function surf(depth: number, z: number, soft: number): number {
  let foam = 0;
  for (let index = 0; index < SURF.length; index += 1) {
    const reach = band(Math.abs(depth - SURF[index][0]), SURF[index][1], soft);
    if (reach <= 0) continue;
    const breakup =
      index === 0 ? 1 : smoothstep(noise(z / SEA.breakup, index * 7.1 + depth / 200), 0.35, 0.65);
    foam = Math.max(foam, reach * breakup);
  }
  return foam;
}

function ships(x: number, z: number, soft: number, palette: Palette): void {
  for (const ship of SHIPS) {
    const dx = x - ship[0];
    const dz = z - ship[1];
    if (Math.abs(dx) > SHIP_LOOK.reach || Math.abs(dz) > SHIP_LOOK.reach) continue;
    const [, , heading, length, wake] = ship;
    const along = dx * Math.cos(heading) + dz * Math.sin(heading);
    const across = Math.abs(dz * Math.cos(heading) - dx * Math.sin(heading));
    const beam = length * SHIP_LOOK.beam;
    const behind = -along - length / 2;
    if (wake && behind > 0) {
      const arm = band(
        Math.abs(across - SHIP_LOOK.arm * behind - beam / 2),
        SHIP_LOOK.armHalf + SHIP_LOOK.armGrow * behind,
        soft,
      );
      const trail = band(across, beam * SHIP_LOOK.trailShare + SHIP_LOOK.trailGrow * behind, soft);
      const fade = Math.max(
        arm * SHIP_LOOK.armShare * Math.exp(-behind / SHIP_LOOK.wakeFade),
        trail * Math.exp(-behind / SHIP_LOOK.trailFade),
      );
      blend(palette.foam, fade * SHIP_LOOK.foam, SEA.foamWater);
    }
    blend(palette.hull, band(across, beam / 2, soft) * band(Math.abs(along), length / 2, soft), 0);
  }
}

function sea(u: number, z: number, x: number, soft: number, palette: Palette): void {
  const depth = Math.max(u - SHORE.beach, 0);
  const shallow = smoothstep(depth, 0, SEA.shallow);
  const body = mixRgb(
    mixRgb(palette.shallow, palette.sea, shallow, scratch),
    palette.deep,
    ramp(depth, SEA.deep),
    scratch,
  );
  blend(body, clamp((u - SHORE.beach) / soft + 0.5, 0, 1), 1);
  blend(palette.foam, surf(depth, z, soft), SEA.foamWater);
  ships(x, z, soft, palette);
}

function road(gap: number, along: number, soft: number, palette: Palette, reach: number): void {
  const end = clamp(reach / soft + 0.5, 0, 1);
  if (gap > ROAD.shoulder + soft || end <= 0) return;
  blend(palette.shoulder, band(gap, ROAD.shoulder, soft) * end, 0);
  blend(palette.asphalt, band(gap, ROAD.asphalt, soft) * end, 0);
  const dash = (along / MARK.dash) % 1 < MARK.gap ? 1 : 0;
  blend(palette.line, band(gap, MARK.centre, soft) * end * dash, 0);
}

function padStripe(x: number, z: number, soft: number, palette: Palette): void {
  const edge = Math.max(Math.abs(x), Math.abs(z));
  blend(palette.stripe, band(Math.abs(edge - SITE.padHalf + MARK.inset), MARK.stripe, soft), 0);
}

function areas(x: number, z: number, soft: number, palette: Palette): void {
  const areaTones = [palette.concrete, palette.old, palette.gravel];
  for (const area of AREAS) {
    const outside = Math.max(Math.abs(x - area[0]) - area[2], Math.abs(z - area[1]) - area[3]);
    if (outside > soft) continue;
    const kind = area[4];
    const slab =
      kind < 2
        ? SLAB.low +
          SLAB.spread * hashIndex(Math.floor(x / SLAB.size) * GRID + Math.floor(z / SLAB.size))
        : 1;
    blend(mixRgb(areaTones[kind], BLACK, 1 - slab, scratch), clamp(0.5 - outside / soft, 0, 1), 0);
  }
  for (const soot of SOOT) {
    const dx = x - soot[0];
    const dz = z - soot[1];
    const reach = Math.hypot(dx, dz);
    if (reach > soot[2] * SOOT_LOOK.reach) continue;
    const [, , radius, strength] = soot;
    const angle = Math.atan2(dz, dx);
    const rays = noise(
      Math.cos(angle) * SOOT_LOOK.rays + OCTAVE_SHIFT,
      Math.sin(angle) * SOOT_LOOK.rays + reach / SOOT_LOOK.ringWave,
    );
    const streak =
      SOOT_LOOK.streak *
      Math.exp(-reach / (radius * SOOT_LOOK.streakReach)) *
      smoothstep(rays, 0.4, 0.75);
    blend(palette.soot, strength * (Math.exp(-((reach / radius) ** 2)) + streak), 0);
  }
}

function capsuleCaster(
  x: number,
  z: number,
  from: number,
  to: number,
  radius: number,
  slope: readonly [number, number],
): Caster {
  const ax = x + slope[0] * from;
  const az = z + slope[1] * from;
  const bx = x + slope[0] * to;
  const bz = z + slope[1] * to;
  const lengthSq = (bx - ax) ** 2 + (bz - az) ** 2;
  return {
    box: [
      Math.min(ax, bx) - radius,
      Math.max(ax, bx) + radius,
      Math.min(az, bz) - radius,
      Math.max(az, bz) + radius,
    ],
    cover: (px, pz, soft) => {
      const share = clamp(((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / lengthSq, 0, 1);
      return band(
        Math.hypot(px - ax - share * (bx - ax), pz - az - share * (bz - az)),
        radius,
        soft,
      );
    },
  };
}

function hallCaster(
  [x, z, width, depth, height]: (typeof HALLS)[number],
  slope: readonly [number, number],
): Caster {
  const low = [x - width / 2, z - depth / 2];
  const high = [x + width / 2, z + depth / 2];
  const tip = slope.map((s) => s * height);
  return {
    box: [
      low[0] + Math.min(0, tip[0]),
      high[0] + Math.max(0, tip[0]),
      low[1] + Math.min(0, tip[1]),
      high[1] + Math.max(0, tip[1]),
    ],
    cover: (px, pz) => {
      const ax = (px - high[0]) / slope[0];
      const bx = (px - low[0]) / slope[0];
      const az = (pz - high[1]) / slope[1];
      const bz = (pz - low[1]) / slope[1];
      const from = Math.max(0, Math.min(ax, bx), Math.min(az, bz));
      const to = Math.min(height, Math.max(ax, bx), Math.max(az, bz));
      return clamp((to - from) / SHADOW.hallSoft, 0, 1);
    },
  };
}

function castersOf(sun: Point): Caster[] {
  const slope = [-sun[0] / sun[1], -sun[2] / sun[1]] as const;
  const tanks = TANKS.map(([x, z, radius, height, sphere]) =>
    sphere
      ? capsuleCaster(
          x,
          z,
          0,
          height - radius * SHADOW.sphereReach,
          radius * SHADOW.sphereRadius,
          slope,
        )
      : capsuleCaster(x, z, 0, height, radius, slope),
  );
  return [...tanks, ...HALLS.map((hall) => hallCaster(hall, slope))];
}

function shadow(
  x: number,
  z: number,
  soft: number,
  casters: readonly Caster[],
  shade: number,
): void {
  let cover = 0;
  for (const { box, cover: coverAt } of casters) {
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) continue;
    cover = Math.max(cover, coverAt(x, z, Math.max(soft, SHADOW.soft)));
  }
  for (let k = 0; k < 3; k += 1) tone[k] *= 1 - shade * cover;
}

interface Row {
  z: number;
  shore: number;
}

interface Column {
  x: number;
  river: number;
  lagoon: number;
  road: number;
}

function columnAt(x: number): Column {
  const lagoonEdge = LAGOON.start - LAGOON.reach * fbm(x / LAGOON.wave, 9.1, 3);
  return { x, river: riverAt(x), lagoon: lagoonEdge, road: highwayZ(x) };
}

function surface(
  column: Column,
  row: Row,
  soft: number,
  palette: Palette,
  casters: readonly Caster[],
  shade: number,
): void {
  const { x, river: centre, lagoon: edge, road: roadZ } = column;
  const { z, shore } = row;
  const fine = land(x, z, palette);
  if (z < LAGOON.start + LAGOON.fringe) lagoon(x, z, soft, edge, shore, palette);
  const u = x - shore;
  shoreline(u, fine, palette);
  river(x, z, soft, centre, shore, palette);
  if (u > SHORE.beach - soft) return sea(u, z, x, soft, palette);
  if (u < -SHORE.dune) {
    farmland(x, z, soft, palette);
    road(Math.abs(z - roadZ), Math.abs(x), soft, palette, SHORE.toe - SHORE.dune - x);
    const siteReach = Math.min(z - ROADS.siteEnd, highwayZ(ROADS.siteX) - z);
    road(Math.abs(x - ROADS.siteX), Math.abs(z), soft, palette, siteReach);
    areas(x, z, soft, palette);
    padStripe(x, z, soft, palette);
  }
  shadow(x, z, soft, casters, shade);
}

function write(pixels: Uint8Array, offset: number): void {
  for (let k = 0; k < CHANNELS; k += 1)
    pixels[offset + k] = Math.round(clamp(tone[k], 0, 1) * BYTE);
}

function groundRows(job: PaintJob & { id: GroundId }, pixels: Uint8Array): (row: number) => void {
  const { size } = job;
  const warp = WARPS[job.id];
  const axis = Array.from({ length: size }, (_, index) => warpAt(warp, (index + 0.5) / size));
  const foot = axis.map((at) => footprintAt(warp, at, size));
  const columns = axis.map(columnAt);
  const palette = paletteOf(job);
  const casters = castersOf(job.sun);
  return (index) => {
    const row = { z: axis[index], shore: shoreAt(axis[index]) };
    for (let column = 0; column < size; column += 1) {
      surface(
        columns[column],
        row,
        Math.max(foot[column], foot[index]),
        palette,
        casters,
        job.shade,
      );
      write(pixels, (index * size + column) * CHANNELS);
    }
  };
}

function detailRows(size: number, pixels: Uint8Array): (row: number) => void {
  const { swell, swellOctaves, slope, grain, grainOctaves, blotch, blotchOctaves, blotchShift } =
    DETAIL;
  const heights = Float32Array.from({ length: size * size }, (_, index) =>
    fbm(
      ((index % size) / size) * swell,
      (Math.floor(index / size) / size) * swell,
      swellOctaves,
      swell - 1,
    ),
  );
  const height = (column: number, row: number) =>
    heights[((row + size) % size) * size + ((column + size) % size)];
  return (row) => {
    for (let column = 0; column < size; column += 1) {
      const u = column / size;
      const v = row / size;
      tone[0] = 0.5 + (height(column + 1, row) - height(column - 1, row)) * size * slope;
      tone[1] = 0.5 + (height(column, row + 1) - height(column, row - 1)) * size * slope;
      tone[2] = fbm(u * grain, v * grain, grainOctaves, grain - 1);
      tone[3] = fbm(u * blotch + blotchShift, v * blotch, blotchOctaves, blotch - 1);
      write(pixels, (row * size + column) * CHANNELS);
    }
  };
}

export function* paintSteps(job: PaintJob): Steps<Uint8Array> {
  const pixels = new Uint8Array(job.size * job.size * CHANNELS);
  const paintRow =
    job.id === 'detail' ? detailRows(job.size, pixels) : groundRows({ ...job, id: job.id }, pixels);
  for (let row = 0; row < job.size; row += 1) {
    paintRow(row);
    if (row % BAND_ROWS === BAND_ROWS - 1) yield;
  }
  return pixels;
}

export function surfaceAt(job: PaintJob, x: number, z: number): readonly number[] {
  surface(columnAt(x), { z, shore: shoreAt(z) }, 1, paletteOf(job), castersOf(job.sun), job.shade);
  return Array.from(tone);
}
