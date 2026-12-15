const INCREMENT = 0x6d2b79f5;
const SHIFT_A = 15;
const SHIFT_B = 7;
const SHIFT_C = 14;
const MIX = 61;
const UINT_RANGE = 4294967296;

export type Random = () => number;

export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + INCREMENT) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> SHIFT_A), value | 1);
    value ^= value + Math.imul(value ^ (value >>> SHIFT_B), value | MIX);
    return ((value ^ (value >>> SHIFT_C)) >>> 0) / UINT_RANGE;
  };
}

export function signed(random: Random): number {
  return random() * 2 - 1;
}

export function between(random: Random, [min, max]: readonly [number, number]): number {
  return min + (max - min) * random();
}
