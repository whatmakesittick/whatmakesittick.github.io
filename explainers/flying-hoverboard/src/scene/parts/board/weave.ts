import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Vector3,
} from 'three';
import { wrapInto } from '@core/math';

const SIZE = 64;
const TOWS = 8;
const TWILL_PERIOD = 4;
const TWILL_OVER = 2;
const SLOPE = 1.6;
const CHANNELS = 4;
const BYTE = 255;

export const WEAVE_TILE_M = 0.03;

function fraction(value: number): number {
  return value - Math.floor(value);
}

export function weaveHeight(u: number, v: number): number {
  const column = Math.floor(u * TOWS);
  const row = Math.floor(v * TOWS);
  const over = wrapInto(column + row, TWILL_PERIOD) < TWILL_OVER;
  const across = over ? fraction(v * TOWS) : fraction(u * TOWS);
  return Math.sin(across * Math.PI) * (over ? 1 : 0.85);
}

export function weaveNormalMap(): DataTexture {
  const pixels = new Uint8Array(SIZE * SIZE * CHANNELS);
  const step = 1 / SIZE;
  const normal = new Vector3();
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const u = (column + 0.5) * step;
      const v = (row + 0.5) * step;
      const du = weaveHeight(u + step, v) - weaveHeight(u - step, v);
      const dv = weaveHeight(u, v + step) - weaveHeight(u, v - step);
      normal.set(-du * SLOPE, -dv * SLOPE, 1).normalize();
      const offset = (row * SIZE + column) * CHANNELS;
      pixels[offset] = Math.round((normal.x * 0.5 + 0.5) * BYTE);
      pixels[offset + 1] = Math.round((normal.y * 0.5 + 0.5) * BYTE);
      pixels[offset + 2] = Math.round((normal.z * 0.5 + 0.5) * BYTE);
      pixels[offset + 3] = BYTE;
    }
  }
  const texture = new DataTexture(pixels, SIZE, SIZE);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
