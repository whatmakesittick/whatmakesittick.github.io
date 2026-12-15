import { clamp } from '@core/math';
import { runNow } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import { TERRAIN_SIZE, terrainTexel } from './terrain';
import { concreteTexel, roadTexel, stoneTexel, treadTexel } from './surfaces';
import type { Painter } from './texel';
import { rippleTexel, riverTexel } from './water';

export interface Recipe {
  width: number;
  height: number;
  blank: readonly [number, number, number, number];
  linear?: boolean;
  clamp?: boolean;
  paint: Painter;
}

const CHANNELS = 4;
const BYTE = 255;
const MID = 128;
const ROWS_PER_STEP = 16;

export const RECIPES = {
  terrain: {
    width: TERRAIN_SIZE,
    height: TERRAIN_SIZE,
    blank: [MID, MID, MID, MID],
    linear: true,
    paint: terrainTexel,
  },
  ripples: { width: 256, height: 256, blank: [MID, MID, 0, MID], linear: true, paint: rippleTexel },
  river: {
    width: 1024,
    height: 128,
    blank: [0, MID, 0, BYTE],
    linear: true,
    clamp: true,
    paint: riverTexel,
  },
  concrete: {
    width: 512,
    height: 512,
    blank: [150, 148, 142, BYTE],
    clamp: true,
    paint: concreteTexel,
  },
  stone: { width: 256, height: 256, blank: [MID, MID, MID, BYTE], paint: stoneTexel },
  tread: { width: 128, height: 128, blank: [140, 140, 140, BYTE], paint: treadTexel },
  road: { width: 128, height: 512, blank: [62, 62, 62, BYTE], paint: roadTexel },
} as const satisfies Record<string, Recipe>;

export type TextureId = keyof typeof RECIPES;

export const TEXTURE_IDS = Object.keys(RECIPES) as TextureId[];

export function pixelCount(id: TextureId): number {
  const { width, height } = RECIPES[id];
  return width * height * CHANNELS;
}

export function* paintRows(
  id: TextureId,
  pixels: Uint8Array,
  stopped = () => false,
): Steps<boolean> {
  const { width, height, paint } = RECIPES[id];
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const texel = paint((column + 0.5) / width, (row + 0.5) / height);
      const offset = (row * width + column) * CHANNELS;
      for (let channel = 0; channel < CHANNELS; channel += 1) {
        pixels[offset + channel] = Math.round(clamp(texel[channel], 0, 1) * BYTE);
      }
    }
    if (row % ROWS_PER_STEP === ROWS_PER_STEP - 1) {
      yield;
      if (stopped()) return false;
    }
  }
  return true;
}

export function paintPixels(id: TextureId): Uint8Array {
  const pixels = new Uint8Array(pixelCount(id));
  runNow(paintRows(id, pixels));
  return pixels;
}
