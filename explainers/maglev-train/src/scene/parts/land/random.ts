import { seededRandom } from '@core/random';
import type { Random } from '@core/random';

const SEED_SCALE = 2 ** 31;

export type Range = readonly [number, number];

export function spotRandom(seed: number): Random {
  return seededRandom(Math.floor(seed * SEED_SCALE));
}

export function extent([from, to]: Range): number {
  return to - from;
}

export function middle([from, to]: Range): number {
  return (from + to) / 2;
}

export function around(centre: number, half: number): Range {
  return [centre - half, centre + half];
}

export function shrunk([from, to]: Range, margin: number): Range {
  return [from + margin, to - margin];
}

export function between(random: Random, [from, to]: Range): number {
  return from + (to - from) * random();
}

export function pick<T>(random: Random, options: readonly T[]): T {
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))];
}

export function weighted<T extends string>(
  random: Random,
  weights: Readonly<Record<T, number>>,
): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return entries[entries.length - 1][0];
}
