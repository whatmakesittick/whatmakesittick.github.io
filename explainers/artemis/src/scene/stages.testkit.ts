import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import { SCENE_OPTIONS } from './sceneOptions';

export function slopesOf(size: ViewportSize): FramingSlopes {
  return framingSlopes(size, lensSlope(SCENE_OPTIONS.camera?.fov));
}

const PHONE_SAFE = { top: 10, right: 0, bottom: 95, left: 0 } as const;

export const PHONE_PAGE: ViewportSize = { width: 390, height: 331, safe: PHONE_SAFE };
export const TALL_PHONE_PAGE: ViewportSize = { width: 390, height: 421, safe: PHONE_SAFE };
export const PHONE_EXPANDED: ViewportSize = { width: 390, height: 844, safe: PHONE_SAFE };
export const LAPTOP: ViewportSize = {
  width: 741,
  height: 720,
  safe: { top: 16, right: 222, bottom: 145, left: 16 },
};
export const DESKTOP: ViewportSize = {
  width: 834,
  height: 900,
  safe: { top: 16, right: 222, bottom: 145, left: 16 },
};

export const EVERY_STAGE = [
  ['a phone', PHONE_PAGE],
  ['a tall phone', TALL_PHONE_PAGE],
  ['an expanded phone', PHONE_EXPANDED],
  ['a laptop', LAPTOP],
  ['a desktop', DESKTOP],
] as const;
