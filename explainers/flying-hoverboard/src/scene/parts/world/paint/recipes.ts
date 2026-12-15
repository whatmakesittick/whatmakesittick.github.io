import { clamp } from '@core/math';
import { runNow } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import { LAYOUTS, pixelCount } from './layouts';
import type { TextureId } from './layouts';
import { concreteTexel, roadTexel, stoneTexel, treadTexel } from './surfaces';
import { terrainTexel } from './terrain';
import type { Painter } from './texel';
import { rippleTexel, riverTexel } from './water';

const CHANNELS = 4;
const BYTE = 255;
const ROWS_PER_STEP = 16;

const PAINTERS: Readonly<Record<TextureId, Painter>> = {
  terrain: terrainTexel,
  ripples: rippleTexel,
  river: riverTexel,
  concrete: concreteTexel,
  stone: stoneTexel,
  tread: treadTexel,
  road: roadTexel,
};

export function* paintRows(
  id: TextureId,
  pixels: Uint8Array,
  stopped = () => false,
): Steps<boolean> {
  const { width, height } = LAYOUTS[id];
  const paint = PAINTERS[id];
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
