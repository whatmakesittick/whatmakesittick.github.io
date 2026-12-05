const MULBERRY_STEP = 0x6d2b79f5;
const UINT_RANGE = 4294967296;
const SHIFT_A = 15;
const SHIFT_B = 7;
const SHIFT_C = 14;
const ODD_A = 61;
const HASH_SCALE = 43758.5453;
const HASH_SALT = 12.9898;
const HASH_SALT_B = 78.233;

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + MULBERRY_STEP) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> SHIFT_A), value | 1);
    value ^= value + Math.imul(value ^ (value >>> SHIFT_B), value | ODD_A);
    return ((value ^ (value >>> SHIFT_C)) >>> 0) / UINT_RANGE;
  };
}

export function hash01(a: number, b = 0): number {
  const value = Math.sin(a * HASH_SALT + b * HASH_SALT_B) * HASH_SCALE;
  return value - Math.floor(value);
}
