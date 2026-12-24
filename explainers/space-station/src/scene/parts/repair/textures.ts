import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { clamp } from '@core/math';
import type { HeightField } from '../../geometry/repair/folds';

export type Texel = readonly [red: number, green: number, blue: number];

export interface WeaveLook {
  readonly lines: number;
  readonly lineDepth: number;
  readonly hollow: number;
  readonly hollowDepth: number;
  readonly soil: HeightField;
}

const ANISOTROPY = 8;
const BYTE = 255;
const HOLLOW_STRIDE = 7;
const LINE_WARP = 260;
const LINE_WIDTH = 1.6;
const UNEVEN = 0.16;
const SOIL = { from: 0.12, depth: 0.2, red: 0.12, blue: 0.42 } as const;

function paint(size: number, colorSpace: string, texel: (x: number, y: number) => Texel) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    const [r, g, b] = texel(i % size, Math.floor(i / size));
    data.set([r * BYTE, g * BYTE, b * BYTE, BYTE], i * 4);
  }
  const texture = new DataTexture(data, size, size);
  texture.colorSpace = colorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}

function reader({ size, data }: HeightField) {
  const wrap = (value: number) => (value + size) % size;
  return (x: number, y: number) => data[wrap(y) * size + wrap(x)];
}

export function reliefTexture(field: HeightField, tile: number): DataTexture {
  const at = reader(field);
  const step = (2 * tile) / field.size;
  return paint(field.size, NoColorSpace, (x, y) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) / step;
    const dy = (at(x, y + 1) - at(x, y - 1)) / step;
    const length = Math.hypot(dx, dy, 1);
    return [0.5 - dx / length / 2, 0.5 - dy / length / 2, 0.5 + 0.5 / length];
  });
}

export function weaveTexture(field: HeightField, look: WeaveLook): DataTexture {
  const at = reader(field);
  const soil = reader(look.soil);
  const shrink = look.soil.size / field.size;
  const period = field.size / look.lines;
  const isThread = (place: number): boolean => {
    const thread = Math.floor(place / period);
    const aside = UNEVEN * period * (1 + Math.sin(thread * 2.4 + look.lines));
    const away = place - thread * period - aside;
    return away >= 0 && away < LINE_WIDTH;
  };
  const worn = (u: number, v: number): number => clamp(0.55 + 1.6 * soil(v + 40, u + 90), 0.1, 1);
  return paint(field.size, SRGBColorSpace, (x, y) => {
    const s = HOLLOW_STRIDE;
    const around = (at(x + s, y) + at(x - s, y) + at(x, y + s) + at(x, y - s)) / 4;
    const hollow = clamp((around - at(x, y)) / look.hollow, 0, 1) * look.hollowDepth;
    const shift = at(x, y) * LINE_WARP;
    const [u, v] = [Math.floor(x * shrink), Math.floor(y * shrink)];
    const dirt = clamp(soil(u, v) - SOIL.from, 0, 1);
    const line = isThread(x + shift) || isThread(y + shift) ? look.lineDepth * worn(u, v) : 0;
    const stain = dirt * SOIL.depth;
    const tone = 1 - hollow - line - stain;
    return [tone, tone * (1 - stain * SOIL.red), tone * (1 - stain * SOIL.blue)];
  });
}

export function wearTexture(field: HeightField, depth: number, colorSpace: string): DataTexture {
  const at = reader(field);
  return paint(field.size, colorSpace, (x, y) => {
    const tone = clamp(1 - depth * at(x, y), 0, 1);
    return [tone, tone, tone];
  });
}
