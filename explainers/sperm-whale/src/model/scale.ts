export const WORLD_UNITS_PER_METRE = 1;

export const BODY_LENGTH_M = 12;
export const BODY_MASS_KG = 15000;
export const CALF_LENGTH_M = 4;
export const CALF_MASS_KG = 1000;
export const BABYSITTER_LENGTH_M = 11;
export const SQUID_MANTLE_M = 0.5;
export const SQUID_LENGTH_M = 1;

export const HEAD_HEIGHT_M = 0.122 * BODY_LENGTH_M;
export const BODY_DEPTH_M = 0.138 * BODY_LENGTH_M;
export const BODY_WIDTH_M = 1.4;
export const FLUKE_SPAN_M = 0.27 * BODY_LENGTH_M;
export const FLIPPER_LENGTH_M = 0.071 * BODY_LENGTH_M;
export const FLIPPER_WIDTH_M = 0.046 * BODY_LENGTH_M;

export const SHARE_FROM_SNOUT = {
  blowhole: 0.042,
  phonicLips: 0.03,
  spermacetiOrgan: 0.13,
  junk: 0.15,
  airSacs: 0.235,
  eye: 0.207,
  lowerJaw: 0.15,
  skull: 0.15,
  flippers: 0.3,
  ribcage: 0.4,
  lungs: 0.4,
  heart: 0.34,
  spine: 0.6,
  hump: 0.55,
  flukes: 0.97,
  head: 0.274,
} as const;

export type ShareId = keyof typeof SHARE_FROM_SNOUT;

export function bodyX(share: number, length = BODY_LENGTH_M): number {
  return length / 2 - share * length;
}

export const SNOUT_X = bodyX(0);
export const TAIL_X = bodyX(1);
export const FLUKE_ROOT_X = bodyX(0.9);
