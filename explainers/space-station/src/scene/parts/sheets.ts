import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import type { Steps } from '@core/scene/pacing';
import type { PartContext } from './context';

export type Pen = CanvasRenderingContext2D;
export type Texel = readonly [number, number, number];

export interface SheetSize {
  readonly width: number;
  readonly height: number;
}

const ANISOTROPY = { software: 1, full: 8 } as const;
const OPAQUE = 255;

function finish(texture: Texture, colour: boolean, software: boolean): Texture {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = software ? ANISOTROPY.software : ANISOTROPY.full;
  texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function cached(context: PartContext, key: string, create: () => Texture): Texture {
  let texture = context.textures.get(key);
  if (!texture) {
    texture = context.tracker.track(create());
    context.textures.set(key, texture);
  }
  return texture;
}

export function grey(value: number, alpha = 1): string {
  const level = Math.round(value);
  return `rgba(${level},${level},${level},${alpha})`;
}

export function drawnSheet(
  context: PartContext,
  key: string,
  { width, height }: SheetSize,
  draw: (pen: Pen) => void,
  colour = true,
): Texture {
  return cached(context, key, () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext('2d');
    if (!pen) return new Texture();
    draw(pen);
    return finish(new CanvasTexture(canvas), colour, context.software);
  });
}

const ROWS_PER_STEP = 32;

export function* computedSheet(
  context: PartContext,
  key: string,
  { width, height }: SheetSize,
  texel: (u: number, v: number, at: number) => Texel,
  colour = true,
): Steps<void> {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      const [r, g, b] = texel((x + 0.5) / width, (y + 0.5) / height, at);
      data[at * 4] = r;
      data[at * 4 + 1] = g;
      data[at * 4 + 2] = b;
      data[at * 4 + 3] = OPAQUE;
    }
    if (y % ROWS_PER_STEP === ROWS_PER_STEP - 1) yield;
  }
  const bytes = new Uint8Array(data.buffer);
  cached(context, key, () =>
    finish(new DataTexture(bytes, width, height), colour, context.software),
  );
}

export function sheet(context: PartContext, key: string): Texture {
  const texture = context.textures.get(key);
  if (!texture) throw new Error(`the ${key} sheet is not ready`);
  return texture;
}
