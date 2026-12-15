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
import type { GroundId, PaintId } from './plan';

export interface PaintJob {
  readonly id: PaintId;
  readonly size: number;
  readonly ground: string;
  readonly sea: string;
  readonly sun: Point;
  readonly shade: number;
  readonly land: number;
}

export interface Painted {
  readonly id: PaintId;
  readonly size: number;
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
const STEP_PIXELS = 4096;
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
  flat: '#c3baa6',
  mud: '#9c9483',
  salt: '#d2cdc0',
  olive: '#6e6c4f',
  shallow: '#56807a',
  foam: '#eceee8',
  concrete: '#d8d5cd',
  old: '#bcb7ad',
  gravel: '#b4ab98',
  asphalt: '#3c3b38',
  shoulder: '#8e8679',
  soot: '#2b2826',
  river: '#61705f',
  lagoon: '#6f9196',
  pond: '#86a0a1',
  hull: '#d8d8d2',
  green: '#5c6346',
  brush: '#4a4b35',
  urban: '#8a8780',
  line: '#e8e4d8',
  stripe: '#d4ae48',
} as const;

const FIELD_TONES = ['#727650', '#7f6f55', '#a2947a', '#5f6648', '#8e8b68', '#978466'] as const;

type Palette = Record<keyof typeof TONES | 'scrub' | 'sea' | 'deep' | 'fieldMean', Rgb> & {
  fields: readonly Rgb[];
};

const CALM_WATER = 0.9;
const LAND = {
  coarse: 1100,
  fine: 150,
  grain: 40,
  grainShare: 0.1,
  warp: 900,
  warpReach: 600,
  region: 2600,
  lomas: [0.55, 0.68],
  mud: 1300,
  mudSpread: [0.36, 0.7],
  salt: [0.36, 0.26],
  saltShare: 0.6,
  dune: [-500, -150],
  duneShare: 0.5,
  cover: 420,
  coverCut: [0.53, 0.65],
  patchBase: 0.3,
  widen: 0.12,
  widenFrom: [15, 250],
  patchFill: [0.4, 0.62],
  lomaLift: 0.12,
  mottle: 16,
  speck: [0.66, 0.76],
  speckShare: 0.6,
  dense: [0.55, 0.7],
  denseShare: 0.35,
  site: [-90, 0],
  siteClear: [800, 1400],
  north: [-1200, -3400],
  south: [1800, 3300],
  channel: 700,
  channelHalf: 4,
  channelZone: [0.52, 0.42],
  basin: 2300,
  basinCut: [0.31, 0.27],
  basinFringe: [0.37, 0.31],
  pondWater: 0.85,
} as const;
const FARM = {
  start: -11000,
  fade: 4000,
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
  shallow: 350,
  deep: [2500, 30000],
  darken: 0.55,
  foamWater: 0.3,
  breakup: 60,
} as const;
const SURF: readonly (readonly [at: number, half: number, strength: number])[] = [
  [4, 5, 1],
  [40, 3, 0.7],
  [85, 3, 0.45],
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
  seaShare: 0.45,
  isles: [0.67, 0.63],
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

export function fbm(x: number, y: number, octaves: number, mask = MASK, soft = 0): number {
  let total = 0;
  let weight = 1;
  let norm = 0;
  let cells = mask;
  for (let octave = 0, px = x, py = y, cell = 1; octave < octaves; octave += 1, cell /= 2) {
    const keep = soft > 0 ? clamp(cell / soft - 1, 0, 1) : 1;
    total += weight * (keep > 0 ? 0.5 + (noise(px, py, cells) - 0.5) * keep : 0.5);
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

function field(x: number, z: number, scale: number, octaves: number, soft: number): number {
  return fbm(x / scale, z / scale + OCTAVE_SHIFT, octaves, MASK, soft / scale);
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
  const fieldMean = new Float64Array(3);
  fields.forEach((field) => field.forEach((value, k) => (fieldMean[k] += value / fields.length)));
  return {
    ...Object.fromEntries(tones),
    scrub: rgb(job.ground),
    sea,
    deep,
    fields,
    fieldMean,
  } as Palette;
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

export function riverAt(x: number): number {
  const { z, swing, wave, wiggle, wiggleWave, phase } = RIVER;
  return z + swing * Math.sin(x / wave) + wiggle * Math.sin(x / wiggleWave + phase);
}

function scrubOn(
  x: number,
  z: number,
  wx: number,
  wz: number,
  soft: number,
  lomas: number,
  palette: Palette,
) {
  const cover = field(wx, wz, LAND.cover, 5, soft) + LAND.lomaLift * lomas;
  const mottle = field(x, z, LAND.mottle, 3, soft);
  const fill = LAND.patchBase + (1 - LAND.patchBase) * ramp(mottle, LAND.patchFill);
  const widen = LAND.widen * smoothstep(soft, LAND.widenFrom[0], LAND.widenFrom[1]);
  const patch = smoothstep(cover, LAND.coverCut[0] - widen, LAND.coverCut[1] + widen);
  const scrub = Math.max(patch * fill, ramp(mottle, LAND.speck) * LAND.speckShare);
  blend(mixRgb(palette.scrub, palette.olive, 0.5, scratch), scrub, 0);
  blend(palette.brush, scrub * ramp(mottle + lomas * 0.1, LAND.dense) * LAND.denseShare, 0);
}

function tidal(x: number, z: number, region: number, soft: number): number {
  const zone =
    Math.max(ramp(z, LAND.north), ramp(z, LAND.south)) *
    ramp(Math.hypot(x - LAND.site[0], z - LAND.site[1]), LAND.siteClear);
  return zone * ramp(region, LAND.channelZone) * (soft > 0 ? 1 : 0);
}

function wetlands(wx: number, wz: number, zone: number, soft: number, palette: Palette): void {
  if (zone <= 0) return;
  const basin = field(wz, wx, LAND.basin, 3, soft);
  blend(palette.mud, ramp(basin, LAND.basinFringe) * zone, 0.2);
  blend(palette.pond, ramp(basin, LAND.basinCut) * zone, LAND.pondWater);
  const ridge = Math.abs(field(wx, wz, LAND.channel, 3, soft) - 0.5) * LAND.channel;
  blend(palette.lagoon, band(ridge, LAND.channelHalf, soft) * zone, CALM_WATER);
}

function land(x: number, z: number, u: number, soft: number, palette: Palette): number {
  const wx = x + LAND.warpReach * (fbm(x / LAND.warp, z / LAND.warp, 2) * 2 - 1);
  const wz = z + LAND.warpReach * (fbm(x / LAND.warp + OCTAVE_SHIFT, z / LAND.warp, 2) * 2 - 1);
  const region = field(wx, wz, LAND.region, 3, soft);
  const mud = field(wz, wx, LAND.mud, 4, soft);
  const fine = field(x, z, LAND.fine, 3, soft);
  const grain = 1 + LAND.grainShare * (field(z, x, LAND.grain, 2, soft) * 2 - 1);
  setTone(mixRgb(palette.flat, palette.mud, ramp(mud, LAND.mudSpread), scratch), grain, 0);
  blend(palette.salt, ramp(mud, LAND.salt) * LAND.saltShare, 0);
  blend(palette.sand, ramp(u, LAND.dune) * LAND.duneShare, 0);
  scrubOn(x, z, wx, wz, soft, ramp(region, LAND.lomas), palette);
  wetlands(wx, wz, tidal(x, z, region, soft), soft, palette);
  return fine;
}

function farmland(x: number, z: number, soft: number, palette: Palette): void {
  const coarse = noise(x / LAND.coarse, z / LAND.coarse);
  const fallow = 1 - ramp(coarse, FARM.fallow);
  const share = smoothstep(x, FARM.start, FARM.start - FARM.fade) * fallow * (1 - tone[3]);
  if (share <= 0) return;
  const visible = 1 - smoothstep(soft, FARM.depth / 4, FARM.depth);
  blend(palette.fieldMean, share * (1 - visible), 0);
  const cos = Math.cos(FARM.angle);
  const sin = Math.sin(FARM.angle);
  const across = (x * cos - z * sin) / FARM.width;
  const along = (x * sin + z * cos) / FARM.depth;
  const cellX = Math.floor(across);
  const cellZ = Math.floor(along);
  const pick = hashIndex((cellX & MASK) * GRID + (cellZ & MASK));
  blend(palette.fields[Math.floor(pick * palette.fields.length)], share * visible, 0);
  const edgeX = Math.min(across - cellX, 1 + cellX - across) * FARM.width;
  const edgeZ = Math.min(along - cellZ, 1 + cellZ - along) * FARM.depth;
  blend(
    palette.brush,
    band(Math.min(edgeX, edgeZ), FARM.lane, soft) * share * visible * FARM.laneShare,
    0,
  );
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
  blend(
    mixRgb(palette.lagoon, palette.sea, clamp(inside / LAGOON.depth, 0, LAGOON.seaShare), scratch),
    water,
    CALM_WATER,
  );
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
  blend(palette.river, band(gap, half, soft), CALM_WATER);
}

function surf(depth: number, z: number, soft: number): number {
  let foam = 0;
  for (let index = 0; index < SURF.length; index += 1) {
    const reach = band(Math.abs(depth - SURF[index][0]), SURF[index][1], soft) * SURF[index][2];
    if (reach <= 0) continue;
    const breakup =
      index === 0 ? 1 : smoothstep(noise(z / SEA.breakup, index * 7.1 + depth / 200), 0.45, 0.7);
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
  const lagoonEdge = LAGOON.start - LAGOON.reach * fbm(x / LAGOON.wave, 9.1, 5);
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
  const u = x - shore;
  const fine = land(x, z, u, soft, palette);
  if (z < LAGOON.start + LAGOON.fringe) lagoon(x, z, soft, edge, shore, palette);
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

function expose(land: number): void {
  for (let k = 0; k < 3; k += 1) tone[k] *= land + (1 - land) * tone[3];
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
      expose(job.land);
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
  const rows = Math.max(1, Math.floor(STEP_PIXELS / job.size));
  for (let row = 0; row < job.size; row += 1) {
    paintRow(row);
    if (row % rows === rows - 1) yield;
  }
  return pixels;
}

export function surfaceAt(job: PaintJob, x: number, z: number): readonly number[] {
  surface(columnAt(x), { z, shore: shoreAt(z) }, 1, paletteOf(job), castersOf(job.sun), job.shade);
  return Array.from(tone);
}
