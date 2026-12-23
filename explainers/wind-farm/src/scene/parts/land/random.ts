import type { Random } from '@core/random';

const HASH_X = 127.1;
const HASH_Y = 311.7;
const HASH_SEED = 74.7;
const HASH_SCALE = 43_758.5453;

export function hash2(x: number, y: number, seed = 0): number {
  const value = Math.sin(x * HASH_X + y * HASH_Y + seed * HASH_SEED) * HASH_SCALE;
  return value - Math.floor(value);
}

export function between(random: Random, [from, to]: readonly [number, number]): number {
  return from + (to - from) * random();
}
