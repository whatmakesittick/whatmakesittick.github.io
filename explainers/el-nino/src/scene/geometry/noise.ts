import { lerp } from '@core/math';

const PRIMES = [374_761_393, 668_265_263, 1_274_126_177] as const;
const SHIFTS = [13, 16] as const;
const UINT32 = 2 ** 32;
const OCTAVE_SCALE = 2.07;
const OCTAVE_SHIFT = 17.3;

function hash(x: number, y: number): number {
  let mixed = (Math.imul(x, PRIMES[0]) + Math.imul(y, PRIMES[1])) | 0;
  mixed = Math.imul(mixed ^ (mixed >>> SHIFTS[0]), PRIMES[2]);
  return ((mixed ^ (mixed >>> SHIFTS[1])) >>> 0) / UINT32;
}

function eased(share: number): number {
  return share * share * (3 - 2 * share);
}

export function noiseAt(x: number, y: number): number {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const across = eased(x - column);
  const near = lerp(hash(column, row), hash(column + 1, row), across);
  const far = lerp(hash(column, row + 1), hash(column + 1, row + 1), across);
  return lerp(near, far, eased(y - row));
}

function layered(x: number, y: number, octaves: number, shape: (value: number) => number): number {
  let sum = 0;
  let total = 0;
  let weight = 1;
  let scale = 1;
  for (let octave = 0; octave < octaves; octave += 1) {
    const shift = octave * OCTAVE_SHIFT;
    sum += shape(noiseAt(x * scale + shift, y * scale - shift)) * weight;
    total += weight;
    weight /= 2;
    scale *= OCTAVE_SCALE;
  }
  return sum / total;
}

export function hills(x: number, y: number, octaves = 4): number {
  return layered(x, y, octaves, (value) => value);
}

export function ridges(x: number, y: number, octaves = 4): number {
  return layered(x, y, octaves, (value) => (1 - Math.abs(2 * value - 1)) ** 2);
}
