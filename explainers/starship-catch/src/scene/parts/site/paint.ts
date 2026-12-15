import { clamp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { Scheme } from '@core/theme';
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
import type { Area, GroundId, PaintId } from './plan';

export interface PaintJob {
  readonly id: PaintId;
  readonly size: number;
  readonly ground: string;
  readonly sea: string;
  readonly sun: Point;
  readonly shade: number;
  readonly land: number;
  readonly scheme: Scheme;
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
  sand: '#ddd1b0',
  dune: '#cdbf9b',
  wet: '#8f856d',
  wrack: '#5e5444',
  flat: '#bfb6a1',
  mud: '#968d7c',
  algal: '#6c6856',
  salt: '#e0dbcf',
  soil: '#a89676',
  grass: '#86865a',
  olive: '#6b6b4b',
  brush: '#474a33',
  shallow: '#56807a',
  surf: '#8a937c',
  plume: '#82835f',
  foam: '#eceee8',
  concrete: '#e8e5dd',
  old: '#c2bdb2',
  gravel: '#bab09a',
  apron: '#cfc6af',
  asphalt: '#393836',
  shoulder: '#b3a991',
  soot: '#2b2826',
  river: '#61705f',
  creek: '#5f7a80',
  lagoon: '#6f9196',
  pond: '#7f9a9c',
  hull: '#d8d8d2',
  urban: '#8a8780',
  line: '#e8e4d8',
  stripe: '#d4ae48',
} as const;

type ToneId = keyof typeof TONES;

const LIGHT_TONES: Partial<Record<ToneId, string>> = {
  sand: '#ebe1c4',
  dune: '#ddd0aa',
  flat: '#dacfb4',
  grass: '#86975a',
  olive: '#62774a',
  brush: '#46603a',
  shallow: '#4c9e98',
  surf: '#94b8a8',
  plume: '#8aa58c',
  creek: '#5e959a',
  lagoon: '#62989a',
  pond: '#77abad',
};

const DARK_TONES: Partial<Record<ToneId, string>> = {
  sand: '#e6cfa8',
  dune: '#d6bd96',
  flat: '#c6b598',
  mud: '#9a8b74',
  salt: '#e6d6c6',
  wet: '#94826c',
};

const FIELD_TONES = ['#727650', '#7f6f55', '#a2947a', '#5f6648', '#8e8b68', '#978466'] as const;

type Palette = Record<ToneId | 'sea' | 'deep' | 'fieldMean', Rgb> & {
  fields: readonly Rgb[];
};

const CALM_WATER = 0.9;
const OPEN_WATER = 1;
const LAND = {
  coarse: 1100,
  warp: 900,
  warpReach: 380,
  rise: 1700,
  riseSouth: [-700, 900],
  riseTilt: 0.1,
  lowFrom: 0.58,
  lowSpan: 0.3,
  lomas: [0.5, 0.76],
  soil: 0.4,
  mud: 1300,
  mudSpread: [0.36, 0.7],
  mudShare: 0.55,
  grain: 40,
  grainShare: 0.07,
  wet: 560,
  wetLift: 0.12,
  damp: [0.5, 0.64],
  dampShare: 0.6,
  dampWater: 0.25,
  algal: [0.6, 0.7],
  algalShare: 0.3,
  algalWater: 0.4,
  sheet: [0.75, 0.77],
  sheetWater: 0.8,
  salt: 760,
  saltCut: [0.55, 0.7],
  saltShare: 0.65,
  site: [-60, -90],
  siteDry: [380, 760],
  dryShare: 0.6,
  drySoil: 0.45,
} as const;
const CREEKS = [
  { scale: 1500, octaves: 3, half: 5, grow: 9, reach: 0, flats: [0.45, 0.7], shift: 0 },
  { scale: 430, octaves: 3, half: 2, grow: 3.5, reach: 220, flats: [0.4, 0.65], shift: 11 },
  { scale: 140, octaves: 2, half: 0.8, grow: 1.4, reach: 80, flats: [0.35, 0.6], shift: 23 },
] as const;
const CREEK = {
  meander: 260,
  meanderReach: 45,
  depth: 0.6,
  bank: 1.35,
  bankPad: 2,
  bankShare: 0.55,
  bankWater: 0.45,
  fringe: 22,
  joinShare: 0.4,
  wetFrom: [0.36, 0.52],
} as const;
const VEG = {
  clump: 46,
  fine: 11,
  fineShare: 0.35,
  edge: 0.1,
  edgeWide: 0.24,
  edgeFrom: [3, 40],
  share: 0.9,
  loma: 0.55,
  upland: 0.42,
  patch: 320,
  patchLow: 0.45,
  patchSpan: 1.1,
  fringe: 0.56,
  ring: 0.5,
  ringPeak: 4,
  verge: 0.4,
  vergeHalf: 26,
  vergeSoft: 30,
  dune: 0.5,
  duneLoma: 0.15,
  dark: [0.5, 0.72],
  darkShare: 0.55,
  clear: [110, 320],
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
  back: 45,
  dry: [-6, 4],
  wrack: 31,
  wrackWobble: 4,
  wrackHalf: 1.1,
  wrackWave: 45,
  wrackShare: 0.55,
  wrackGaps: [0.35, 0.6],
  wet: [30, 46],
  wetWater: 0.3,
  swash: [48, 60],
  swashShare: 0.3,
  swashWater: 0.55,
  wobble: 20,
  spread: 0.012,
  wave: 2600,
} as const;
const DUNE = {
  crest: 0.45,
  width: 0.62,
  height: 3,
  swell: 2.6,
  swellWave: 110,
  hummock: 2,
  hummockWave: 24,
  step: 2,
  light: 0.7,
  minSun: 0.3,
  range: [0.64, 1.3],
  vegAt: 0.6,
  vegHalf: 0.42,
  vegSoft: 30,
} as const;
const SEA = {
  surfZone: [40, 240],
  shallow: [150, 1600],
  deep: [2500, 30000],
  darken: 0.55,
  breakup: 90,
  churn: 0.16,
  patch: 7000,
  patchShare: 1.1,
  wind: 0.42,
  streakAlong: 12000,
  streakAcross: 700,
  streak: [0.6, 0.78],
  streakShare: 0.035,
  streakFrom: [500, 2500],
  plumeAlong: 3400,
  plumeDrift: -900,
  plumeOut: 3500,
  plumeShare: 0.8,
} as const;
const SURF: readonly (readonly [at: number, half: number, strength: number, tail: number])[] = [
  [2, 4, 1, 8],
  [26, 5, 0.95, 26],
  [58, 5.5, 0.85, 30],
  [98, 5, 0.7, 30],
  [150, 4, 0.45, 22],
];
const SURF_TAIL = 0.5;
const SURF_BREAK = [0.35, 0.6] as const;
const LAGOON = {
  start: -3600,
  reach: 1400,
  wave: 4000,
  ragged: 650,
  raggedScale: 1300,
  lobes: 5000,
  lobeEast: 0.25,
  lobeScale: 5200,
  grass: 2400,
  grassShare: 0.35,
  grassCut: [0.45, 0.65],
  island: 1100,
  wobble: 300,
  wobbleWave: 1800,
  west: -12000,
  westReach: 5000,
  westWave: 9000,
  soft: 30,
  depth: 1500,
  seaShare: 0.45,
  shoal: 220,
  isles: [0.8, 0.77],
  shoals: [0.6, 0.76],
  shoalShare: 0.4,
  isleWave: 1100,
  fringe: 700,
  wetLift: 0.3,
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
const ROAD = { asphalt: 4.5, shoulder: 8, beach: 6 } as const;
const APRON = { reach: 34, wobble: 0.45, wave: 28, share: 0.85 } as const;
const SLAB = { size: 9, low: 0.94, spread: 0.1 } as const;
const SOOT_LOOK = { reach: 4, streak: 0.35, streakReach: 1.6, rays: 6, ringWave: 40 } as const;
const SHIP_LOOK = {
  reach: 4000,
  beam: 0.15,
  wakeFade: 1300,
  trailFade: 900,
  offshore: [400, 1500],
  arm: 0.3,
  armHalf: 4,
  armGrow: 0.01,
  trailGrow: 0.05,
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
const scratchB = new Float64Array(3);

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
  const overrides = job.scheme === 'light' ? LIGHT_TONES : DARK_TONES;
  const tones = Object.entries(TONES).map(([key, hex]) => [
    key,
    rgb(overrides[key as ToneId] ?? hex),
  ]);
  const sea = rgb(job.sea);
  const deep = mixRgb(sea, BLACK, 1 - SEA.darken);
  const fields = FIELD_TONES.map(rgb);
  const fieldMean = new Float64Array(3);
  fields.forEach((field) => field.forEach((value, k) => (fieldMean[k] += value / fields.length)));
  const palette = { ...Object.fromEntries(tones), sea, deep, fields, fieldMean } as Palette;
  mixRgb(palette.soil, rgb(job.ground), 0.5, palette.soil);
  return palette;
}

function ramp(value: number, range: readonly [number, number]): number {
  return smoothstep(value, range[0], range[1]);
}

function mixRgb(from: Rgb, to: Rgb, share: number, into: Rgb = new Float64Array(3)): Rgb {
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

function vegetation(
  x: number,
  z: number,
  density: number,
  loma: number,
  soft: number,
  palette: Palette,
) {
  if (density <= 0.01) return;
  const clump =
    field(x, z, VEG.clump, 3, soft) * (1 - VEG.fineShare) +
    field(z, x, VEG.fine, 2, soft) * VEG.fineShare;
  const edge = VEG.edge + VEG.edgeWide * ramp(soft, VEG.edgeFrom);
  const cover = smoothstep(clump, 1 - density - edge, 1 - density + edge);
  blend(mixRgb(palette.grass, palette.olive, loma, scratchB), cover * VEG.share, 0);
  blend(palette.brush, cover * loma * ramp(clump, VEG.dark) * VEG.darkShare, 0);
}

const creekState = { water: 0, bank: 0, fringe: 0 };

function creeks(wx: number, wz: number, low: number, wet: number, soft: number): void {
  creekState.water = 0;
  creekState.bank = 0;
  creekState.fringe = 0;
  if (low <= 0) return;
  const mx = wx + CREEK.meanderReach * (field(wz, wx, CREEK.meander, 2, soft) * 2 - 1);
  const mz = wz + CREEK.meanderReach * (field(wx, wz, CREEK.meander, 2, soft) * 2 - 1);
  const drains = ramp(wet, CREEK.wetFrom);
  let gap = Infinity;
  for (const level of CREEKS) {
    const join = level.reach ? Math.exp(-gap / level.reach) : 1;
    const presence = ramp(low, level.flats) * join * (level.reach ? drains : 1);
    if (presence <= 0.01) break;
    const reach = field(mx + level.shift * level.scale, mz, level.scale, level.octaves, soft);
    const distance = Math.abs(reach - 0.5) * level.scale * CREEK.depth;
    const half = level.half + level.grow * (level.reach ? join * CREEK.joinShare : low);
    const bank = half * CREEK.bank + CREEK.bankPad;
    creekState.water = Math.max(creekState.water, band(distance, half, soft) * presence);
    creekState.bank = Math.max(
      creekState.bank,
      band(distance, bank, soft + CREEK.bankPad) * presence,
    );
    creekState.fringe = Math.max(
      creekState.fringe,
      band(distance, bank + CREEK.fringe, soft + CREEK.fringe) * presence,
    );
    gap = Math.min(gap, distance);
  }
}

function flats(
  x: number,
  z: number,
  inside: number,
  roadGap: number,
  soft: number,
  palette: Palette,
): void {
  const wx = x + LAND.warpReach * (fbm(x / LAND.warp, z / LAND.warp, 2) * 2 - 1);
  const wz = z + LAND.warpReach * (fbm(x / LAND.warp + OCTAVE_SHIFT, z / LAND.warp, 2) * 2 - 1);
  const site = Math.hypot(wx - LAND.site[0], wz - LAND.site[1]);
  const dry = 1 - ramp(site, LAND.siteDry);
  const rise =
    field(wx, wz, LAND.rise, 4, soft) + LAND.riseTilt * (2 * ramp(z, LAND.riseSouth) - 1);
  const loma = ramp(rise, LAND.lomas);
  const low = clamp((LAND.lowFrom - rise) / LAND.lowSpan, 0, 1) * (1 - dry);
  const lagoonWet = Number.isFinite(inside)
    ? LAGOON.wetLift * ramp(inside, [-LAGOON.fringe, 0])
    : 0;
  const wet =
    field(wz, wx, LAND.wet, 5, soft) + LAND.wetLift * (low - 0.5) + lagoonWet - dry * LAND.dryShare;
  const grain = 1 + LAND.grainShare * (field(z, x, LAND.grain, 2, soft) * 2 - 1);
  const mud = ramp(field(wz, wx, LAND.mud, 4, soft), LAND.mudSpread) * LAND.mudShare;
  setTone(mixRgb(palette.flat, palette.mud, mud, scratch), grain, 0);
  blend(palette.soil, Math.max(loma * LAND.soil, dry * LAND.drySoil), 0);
  const damp = ramp(wet, LAND.damp);
  const salt = ramp(field(wx, wz, LAND.salt, 4, soft), LAND.saltCut) * (1 - loma) * (1 - damp);
  blend(palette.salt, salt * LAND.saltShare, 0);
  blend(palette.mud, damp * LAND.dampShare, LAND.dampWater);
  blend(palette.algal, ramp(wet, LAND.algal) * LAND.algalShare, LAND.algalWater);
  creeks(wx, wz, low, wet, soft);
  const { water, bank, fringe } = creekState;
  blend(palette.mud, bank * CREEK.bankShare, CREEK.bankWater);
  const sheet = ramp(wet, LAND.sheet);
  const ring = damp * (1 - damp) * VEG.ringPeak;
  const verge = band(roadGap, VEG.vergeHalf, VEG.vergeSoft);
  const clear = ramp(site, VEG.clear);
  const density =
    Math.max(
      Math.max(loma * VEG.loma, (1 - low) * VEG.upland),
      fringe * VEG.fringe,
      ring * VEG.ring,
      verge * VEG.verge,
    ) *
    clear *
    (1 - sheet) *
    (1 - bank);
  const patch = VEG.patchLow + VEG.patchSpan * field(wz, wx, VEG.patch, 3, soft);
  vegetation(x, z, density * patch, loma, soft, palette);
  blend(palette.creek, water, CALM_WATER);
  blend(palette.pond, sheet, LAND.sheetWater);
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

function lagoonInside(x: number, z: number, soft: number, edge: number, shore: number): number {
  if (z > LAGOON.start + LAGOON.ragged + LAGOON.fringe) return -Infinity;
  const east = shore - LAGOON.island + LAGOON.wobble * (noise(z / LAGOON.wobbleWave, 4.2) * 2 - 1);
  const west = LAGOON.west - LAGOON.westReach * fbm(z / LAGOON.westWave, 2.7, 3);
  const ragged = LAGOON.ragged * (field(x, z, LAGOON.raggedScale, 5, soft) * 2 - 1);
  const lobes = LAGOON.lobes * (field(z, x, LAGOON.lobeScale, 3, soft) * 2 - 1);
  return Math.min(edge - z + lobes, east - x + lobes * LAGOON.lobeEast, x - west + lobes) + ragged;
}

function lagoon(x: number, z: number, inside: number, soft: number, palette: Palette) {
  if (inside < -soft) return;
  const isle = field(x, z, LAGOON.isleWave, 3, soft);
  const water = clamp(inside / Math.max(soft, LAGOON.soft) + 0.5, 0, 1) * ramp(isle, LAGOON.isles);
  const shoal = ramp(inside, [0, LAGOON.shoal]);
  mixRgb(palette.algal, palette.lagoon, shoal, scratchB);
  mixRgb(scratchB, palette.sea, clamp(inside / LAGOON.depth, 0, LAGOON.seaShare), scratchB);
  const grass = ramp(field(x, z, LAGOON.grass, 4, soft), LAGOON.grassCut) * LAGOON.grassShare;
  mixRgb(scratchB, palette.olive, grass * shoal, scratchB);
  mixRgb(scratchB, palette.flat, ramp(isle, LAGOON.shoals) * LAGOON.shoalShare, scratchB);
  blend(scratchB, water, CALM_WATER);
}

function duneHeight(u: number, z: number, soft: number): number {
  const across = 1 - Math.abs(u + SHORE.dune * DUNE.crest) / (SHORE.dune * DUNE.width);
  if (across <= 0) return 0;
  const hump = across * across * (3 - 2 * across);
  const swell = DUNE.height + DUNE.swell * (field(z, u, DUNE.swellWave, 2, soft) * 2 - 1);
  return hump * swell + across * DUNE.hummock * field(u, z, DUNE.hummockWave, 2, soft);
}

function duneShade(u: number, z: number, soft: number, sun: Point): number {
  const step = Math.max(DUNE.step, soft);
  const height = duneHeight(u, z, soft);
  const slopeU = (duneHeight(u + step, z, soft) - height) / step;
  const slopeZ = (duneHeight(u, z + step, soft) - height) / step;
  const lit = (sun[1] - slopeU * sun[0] - slopeZ * sun[2]) / Math.hypot(slopeU, 1, slopeZ);
  const relief = (DUNE.light * (lit - sun[1])) / Math.max(sun[1], DUNE.minSun);
  return clamp(1 + relief, DUNE.range[0], DUNE.range[1]);
}

function shoreline(x: number, z: number, u: number, soft: number, palette: Palette, sun: Point) {
  if (u < -SHORE.dune - SHORE.back) return;
  blend(palette.dune, smoothstep(u, -SHORE.dune - SHORE.back, -SHORE.dune + 10), 0);
  const grass = band(
    Math.abs(u + SHORE.dune * DUNE.vegAt),
    SHORE.dune * DUNE.vegHalf,
    DUNE.vegSoft,
  );
  vegetation(x, z, grass * VEG.dune, VEG.duneLoma, soft, palette);
  blend(palette.sand, ramp(u, SHORE.dry), 0);
  const wrackAt = SHORE.wrack + SHORE.wrackWobble * (noise(z / SHORE.wave, 5.5) * 2 - 1);
  const wrack = band(Math.abs(u - wrackAt), SHORE.wrackHalf, soft);
  blend(
    palette.wrack,
    wrack * ramp(noise(z / SHORE.wrackWave, 8.8), SHORE.wrackGaps) * SHORE.wrackShare,
    0,
  );
  blend(palette.wet, ramp(u, SHORE.wet), SHORE.wetWater);
  blend(palette.algal, ramp(u, SHORE.swash) * SHORE.swashShare, SHORE.swashWater);
  const shade = u < 0 ? duneShade(u, z, soft, sun) : 1;
  for (let k = 0; k < 3; k += 1) tone[k] *= shade;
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
  blend(palette.olive, band(gap, half + RIVER.bank, RIVER.bankSoft + soft) * 0.6, 0);
  blend(palette.algal, band(gap, half + CREEK.bankPad * 2, soft + CREEK.bankPad) * 0.6, 0.4);
  blend(palette.river, band(gap, half, soft), CALM_WATER);
}

function surf(depth: number, z: number, soft: number): number {
  let foam = 0;
  for (let index = 0; index < SURF.length; index += 1) {
    const [at, half, strength, tail] = SURF[index];
    const front = band(Math.abs(depth - at), half, soft);
    const behind = depth < at ? Math.exp((depth - at) / tail) * SURF_TAIL : 0;
    const reach = Math.max(front, behind) * strength;
    if (reach <= 0.01) continue;
    const breakup =
      index === 0 ? 1 : ramp(noise(z / SEA.breakup, index * 7.1 + depth / 200), SURF_BREAK);
    foam = Math.max(foam, reach * breakup);
  }
  return foam;
}

function ships(x: number, z: number, depth: number, soft: number, palette: Palette): void {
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
      blend(palette.foam, fade * SHIP_LOOK.foam * ramp(depth, SHIP_LOOK.offshore), OPEN_WATER);
    }
    blend(palette.hull, band(across, beam / 2, soft) * band(Math.abs(along), length / 2, soft), 0);
  }
}

const MOUTH_Z = riverAt(SHORE.toe);

function seaBody(x: number, z: number, depth: number, soft: number, palette: Palette): Rgb {
  const body = mixRgb(palette.surf, palette.shallow, ramp(depth, SEA.surfZone), scratch);
  mixRgb(body, palette.sea, ramp(depth, SEA.shallow), body);
  mixRgb(body, palette.deep, ramp(depth, SEA.deep), body);
  const patch = field(x, z, SEA.patch, 3, soft) - 0.5;
  mixRgb(body, patch < 0 ? palette.deep : palette.sea, Math.abs(patch) * SEA.patchShare, body);
  const along = (z - MOUTH_Z - SEA.plumeDrift) / (SEA.plumeAlong + depth);
  const plume =
    Math.exp(-along * along - depth / SEA.plumeOut) * field(z, x, SEA.plumeAlong, 3, soft);
  return mixRgb(body, palette.plume, plume * SEA.plumeShare * 2, body);
}

function streaks(x: number, z: number, depth: number, soft: number): number {
  const along = x * Math.cos(SEA.wind) + z * Math.sin(SEA.wind);
  const across = z * Math.cos(SEA.wind) - x * Math.sin(SEA.wind);
  const lines = fbm(
    along / SEA.streakAlong,
    across / SEA.streakAcross,
    3,
    MASK,
    soft / SEA.streakAcross,
  );
  return ramp(lines, SEA.streak) * ramp(depth, SEA.streakFrom) * SEA.streakShare;
}

function sea(u: number, z: number, x: number, soft: number, palette: Palette): void {
  const depth = Math.max(u - SHORE.beach, 0);
  blend(
    seaBody(x, z, depth, soft, palette),
    clamp((u - SHORE.beach) / soft + 0.5, 0, 1),
    OPEN_WATER,
  );
  blend(palette.foam, streaks(x, z, depth, soft), OPEN_WATER);
  blend(palette.foam, SEA.churn * (1 - ramp(depth, SEA.surfZone)), OPEN_WATER);
  blend(palette.foam, surf(depth, z, soft), OPEN_WATER);
  ships(x, z, depth, soft, palette);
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

function outsideOf(area: Area, x: number, z: number): number {
  return Math.max(Math.abs(x - area[0]) - area[2], Math.abs(z - area[1]) - area[3]);
}

function areas(x: number, z: number, soft: number, palette: Palette): void {
  const areaTones = [palette.concrete, palette.old, palette.gravel];
  const reach =
    APRON.reach * (1 - APRON.wobble + 2 * APRON.wobble * noise(x / APRON.wave, z / APRON.wave));
  for (const area of AREAS) {
    const outside = outsideOf(area, x, z);
    if (outside > APRON.reach * 2 + soft) continue;
    blend(palette.apron, smoothstep(outside, reach + soft, 0) * APRON.share, 0);
  }
  for (const area of AREAS) {
    const outside = outsideOf(area, x, z);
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
  job: PaintJob,
): void {
  const { x, river: centre, lagoon: edge, road: roadZ } = column;
  const { z, shore } = row;
  const u = x - shore;
  const inside = lagoonInside(x, z, soft, edge, shore);
  flats(x, z, inside, Math.abs(z - roadZ), soft, palette);
  lagoon(x, z, inside, soft, palette);
  shoreline(x, z, u, soft, palette, job.sun);
  river(x, z, soft, centre, shore, palette);
  if (u > SHORE.beach - soft) return sea(u, z, x, soft, palette);
  if (u < ROAD.beach) road(Math.abs(z - roadZ), Math.abs(x), soft, palette, shore + ROAD.beach - x);
  if (u < -SHORE.dune) {
    farmland(x, z, soft, palette);
    const siteReach = Math.min(z - ROADS.siteEnd, highwayZ(ROADS.siteX) - z);
    road(Math.abs(x - ROADS.siteX), Math.abs(z), soft, palette, siteReach);
    areas(x, z, soft, palette);
    padStripe(x, z, soft, palette);
  }
  shadow(x, z, soft, casters, job.shade);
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
      surface(columns[column], row, Math.max(foot[column], foot[index]), palette, casters, job);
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

export function surfaceAt(job: PaintJob, x: number, z: number, soft = 1): readonly number[] {
  surface(columnAt(x), { z, shore: shoreAt(z) }, soft, paletteOf(job), castersOf(job.sun), job);
  expose(job.land);
  return Array.from(tone);
}
