import type { Random } from '@core/random';

export function between(random: Random, min: number, max: number): number {
  return min + (max - min) * random();
}
