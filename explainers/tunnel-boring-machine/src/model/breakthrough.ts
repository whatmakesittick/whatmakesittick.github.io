import { clamp, lerp, smoothstep } from '@core/math';
import type { Lump, PlugReading } from '../ids';
import { BULGE_M, GRAVITY } from './constants';
import { PORTAL, SHAFT } from './layout';
import { MOMENTS, PHASE_RANGES, distanceAt } from './timeline';

export const LUMP_COUNT = 40;
export const FIRST_FALL_LUMPS = 10;
export const LUMP_SIZE_M = { min: 0.3, max: 1.2 } as const;
export const LUMP_DRIFT_M_PER_S = 0.8;
export const HEAP_CLEAR_S: readonly [number, number] = [
  PHASE_RANGES.intoShaft[0],
  PHASE_RANGES.intoShaft[0] + 6,
];
const FIRST_FALL_SHARE = 0.25;
const UPPER_THIRD_Y = PORTAL.diameter / 6;
const RELEASE_MARGIN_S = 0.5;
const LANDING_DELAY_S = 1.2;
const DUST: readonly (readonly [number, number])[] = [
  [112.5, 0],
  [113.5, 0.3],
  [118, 0.3],
  [118.5, 0.5],
  [123, 0.5],
  [123.5, 0.8],
  [127, 0.8],
  [127.5, 1],
  [137, 1],
  [146, 0.2],
  [152, 0],
];
const HASH = { a: 12.9898, b: 43758.5453 } as const;

function hash(value: number): number {
  const raw = Math.sin(value * HASH.a) * HASH.b;
  return raw - Math.floor(raw);
}

function sample(samples: readonly (readonly [number, number])[], s: number): number {
  const after = samples.findIndex(([t]) => t >= s);
  if (after <= 0) return after === 0 ? samples[0][1] : samples[samples.length - 1][1];
  const [s0, v0] = samples[after - 1];
  const [s1, v1] = samples[after];
  return lerp(v0, v1, (s - s0) / (s1 - s0));
}

export function fallenAt(s: number): number {
  const first = FIRST_FALL_SHARE * smoothstep(s, MOMENTS.firstFall, MOMENTS.groundGone);
  const rest = (1 - FIRST_FALL_SHARE) * smoothstep(s, MOMENTS.groundGone, MOMENTS.headThrough);
  return first + rest;
}

function clearedAt(s: number): number {
  return smoothstep(s, HEAP_CLEAR_S[0], HEAP_CLEAR_S[1]);
}

export function plugAt(s: number): PlugReading {
  const open = s >= MOMENTS.headThrough;
  return {
    thickness: open ? 0 : Math.max(0, distanceAt(s) - PORTAL.plugRecess),
    dust: sample(DUST, s),
    bulge: BULGE_M * smoothstep(s, MOMENTS.bulge, MOMENTS.cracks),
    crack: smoothstep(s, MOMENTS.cracks, MOMENTS.firstFall),
    fallen: fallenAt(s),
    heap: fallenAt(s - LANDING_DELAY_S) * (1 - clearedAt(s)),
    open,
  };
}

interface LumpSeed {
  x: number;
  y: number;
  size: number;
  release: number;
}

function lumpSeed(index: number): LumpSeed {
  const radius = (PORTAL.diameter / 2) * Math.sqrt(hash(index + 1));
  const angle = 2 * Math.PI * hash(index + 101);
  const first = index < FIRST_FALL_LUMPS;
  const x = radius * Math.sin(angle);
  const rawY = radius * Math.cos(angle);
  const y = first ? Math.max(rawY, UPPER_THIRD_Y) : rawY;
  const window = first
    ? [MOMENTS.firstFall, MOMENTS.groundGone - RELEASE_MARGIN_S]
    : [MOMENTS.groundGone, MOMENTS.headThrough - RELEASE_MARGIN_S];
  const height = clamp((PORTAL.diameter / 2 - y) / PORTAL.diameter, 0, 1);
  const release = lerp(window[0], window[1], first ? hash(index + 201) : height);
  const size = lerp(LUMP_SIZE_M.min, LUMP_SIZE_M.max, hash(index + 301));
  return { x, y, size, release };
}

export const LUMP_SEEDS: readonly LumpSeed[] = Array.from({ length: LUMP_COUNT }, (_, i) =>
  lumpSeed(i),
);

function lumpAt(seed: LumpSeed, s: number): Lump {
  const since = Math.max(0, s - seed.release);
  const floor = SHAFT.floorY + seed.size / 2;
  const fallTime = Math.sqrt((2 * (seed.y - floor)) / GRAVITY);
  const airborne = Math.min(since, fallTime);
  const y = Math.max(floor, seed.y - 0.5 * GRAVITY * airborne * airborne);
  const z = -PORTAL.plugRecess + LUMP_DRIFT_M_PER_S * airborne;
  return {
    position: [seed.x, y, z],
    spin: since,
    size: seed.size * (1 - clearedAt(s)),
    landed: since >= fallTime,
  };
}

export function lumpsAt(s: number): readonly Lump[] {
  return LUMP_SEEDS.filter((seed) => s >= seed.release).map((seed) => lumpAt(seed, s));
}
