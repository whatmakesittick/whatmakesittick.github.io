import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import { CAMERA } from '../model';
import type { LiveFilm } from './assembly';

export const STEADY: LiveFilm = {
  simplify: () => false,
  enrich: () => false,
  breathe: () => undefined,
};

const PHONE_SAFE = { top: 0, right: 112, bottom: 95, left: 0 } as const;
const WIDE_SAFE = { top: 0, right: 231, bottom: 145, left: 0 } as const;

export const PHONE_PAGE: ViewportSize = { width: 390, height: 331, safe: PHONE_SAFE };
export const TALL_PHONE_PAGE: ViewportSize = { width: 390, height: 421, safe: PHONE_SAFE };
export const PHONE_EXPANDED: ViewportSize = { width: 390, height: 844, safe: PHONE_SAFE };
export const LAPTOP: ViewportSize = { width: 741, height: 720, safe: WIDE_SAFE };
export const DESKTOP: ViewportSize = { width: 834, height: 900, safe: WIDE_SAFE };

export const EVERY_STAGE = [
  ['a phone', PHONE_PAGE],
  ['a tall phone', TALL_PHONE_PAGE],
  ['an expanded phone', PHONE_EXPANDED],
  ['a laptop', LAPTOP],
  ['a desktop', DESKTOP],
] as const;

export function slopesOf(size: ViewportSize): FramingSlopes {
  return framingSlopes(size, lensSlope(CAMERA.fov));
}
