export type Random = () => number;

const STEP = 0x6d2b79f5;
const SHIFT_A = 15;
const SHIFT_B = 7;
const SHIFT_C = 14;
const ODD_A = 1;
const ODD_B = 61;
const UINT32 = 2 ** 32;

export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + STEP) >>> 0;
    let mixed = Math.imul(state ^ (state >>> SHIFT_A), state | ODD_A);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> SHIFT_B), mixed | ODD_B);
    return ((mixed ^ (mixed >>> SHIFT_C)) >>> 0) / UINT32;
  };
}
