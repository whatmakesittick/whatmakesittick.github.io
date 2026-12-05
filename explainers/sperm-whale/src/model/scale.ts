export const BODY_LENGTH_M = 12;
export const CALF_LENGTH_M = 4;
export const BABYSITTER_LENGTH_M = 11;

export const HEAD_HEIGHT_M = 0.122 * BODY_LENGTH_M;
export const FLUKE_SPAN_M = 0.27 * BODY_LENGTH_M;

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
