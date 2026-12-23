import { wrapInto } from '@core/math';
import type { Random } from '@core/random';

const HASH = { x: 127.1, y: 311.7, seed: 74.7, scale: 43758.5453 } as const;
const GAIN = 0.5;
const LACUNARITY = 2;

export function hash2(x: number, y: number, seed = 0): number {
  const value = Math.sin(x * HASH.x + y * HASH.y + seed * HASH.seed) * HASH.scale;
  return value - Math.floor(value);
}

export function between(random: Random, from: number, to: number): number {
  return from + (to - from) * random();
}

export function signed(random: Random): number {
  return random() * 2 - 1;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function wrap(index: number, period: number): number {
  return period > 0 ? wrapInto(index, period) : index;
}

function lattice(x: number, y: number, periodX: number, periodY: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const at = (i: number, j: number) => hash2(wrap(i, periodX), wrap(j, periodY), seed);
  const a = at(x0, y0);
  const b = at(x0 + 1, y0);
  const c = at(x0, y0 + 1);
  const d = at(x0 + 1, y0 + 1);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

function octaves(count: number, sample: (scale: number, octave: number) => number): number {
  let total = 0;
  let weight = 1;
  let norm = 0;
  let scale = 1;
  for (let octave = 0; octave < count; octave += 1) {
    total += weight * sample(scale, octave);
    norm += weight;
    weight *= GAIN;
    scale *= LACUNARITY;
  }
  return total / norm;
}

export function tileNoise(
  u: number,
  v: number,
  cellsU: number,
  cellsV: number,
  count: number,
  seed = 0,
): number {
  return octaves(count, (scale, octave) => {
    const periodU = cellsU * scale;
    const periodV = cellsV * scale;
    return lattice(u * periodU, v * periodV, periodU, periodV, seed + octave);
  });
}

export function fieldNoise(x: number, y: number, count: number, seed = 0): number {
  return octaves(count, (scale, octave) => lattice(x * scale, y * scale, 0, 0, seed + octave));
}
