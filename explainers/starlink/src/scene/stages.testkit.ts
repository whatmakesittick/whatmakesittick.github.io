import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import { SCENE_OPTIONS } from './index';

export function slopesOf(size: ViewportSize): FramingSlopes {
  return framingSlopes(size, lensSlope(SCENE_OPTIONS.camera?.fov));
}

function sizeOf(width: number, height: number, top: number, bottom: number): ViewportSize {
  return { width, height, safe: { top, right: 0, bottom, left: 0 } };
}

export const PHONE_PAGE = sizeOf(390, 332, 10, 95);
export const TALL_PHONE_PAGE = sizeOf(390, 421, 10, 95);
export const PHONE_EXPANDED = sizeOf(390, 844, 10, 95);
export const PHONE_ON_ITS_SIDE = sizeOf(844, 390, 10, 95);
export const DESKTOP = sizeOf(834, 900, 83, 145);
export const LAPTOP = sizeOf(741, 720, 83, 185);
export const DESKTOP_EXPANDED = sizeOf(1440, 900, 83, 145);

export const PHONE_STAGES = [
  ['a phone', PHONE_PAGE],
  ['a tall phone', TALL_PHONE_PAGE],
  ['an expanded phone', PHONE_EXPANDED],
] as const;

export const EVERY_STAGE = [
  ...PHONE_STAGES,
  ['a phone on its side', PHONE_ON_ITS_SIDE],
  ['a desktop', DESKTOP],
  ['a laptop', LAPTOP],
  ['an expanded desktop', DESKTOP_EXPANDED],
] as const;
