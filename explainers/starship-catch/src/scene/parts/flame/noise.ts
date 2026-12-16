import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGFormat,
  RepeatWrapping,
} from 'three';
import type { Texture } from 'three';
import { lerp } from '@core/math';
import { glslFloat } from '@core/scene/shaderPatch';
import type { PartContext } from '../context';

const TILE = { pixels: 256, cells: 16, octaves: 3 } as const;
const CHANNELS = 2;
const BYTE = 0xff;

function lattice(x: number, y: number, octave: number): number {
  const wave = Math.sin(x * 127.1 + y * 311.7 + octave * 74.7) * 43758.5453;
  return wave - Math.floor(wave);
}

function octaveOf(octave: number): (column: number, row: number) => number {
  const cells = TILE.cells * 2 ** octave;
  const step = cells / TILE.pixels;
  const nodes = Float32Array.from({ length: cells * cells }, (_, index) =>
    lattice(index % cells, Math.floor(index / cells), octave),
  );
  const ease = (share: number) => share * share * (3 - 2 * share);
  return (column, row) => {
    const x = Math.floor(column * step);
    const y = Math.floor(row * step);
    const across = ease(column * step - x);
    const right = (x + 1) % cells;
    const low = y * cells;
    const high = ((y + 1) % cells) * cells;
    return lerp(
      lerp(nodes[low + x], nodes[low + right], across),
      lerp(nodes[high + x], nodes[high + right], across),
      ease(row * step - y),
    );
  };
}

export function noisePixels(): Uint8Array {
  const octaves = Array.from({ length: TILE.octaves }, (_, octave) => octaveOf(octave));
  const pixels = new Uint8Array(TILE.pixels * TILE.pixels * CHANNELS);
  for (let index = 0; index < TILE.pixels * TILE.pixels; index += 1) {
    const column = index % TILE.pixels;
    const row = Math.floor(index / TILE.pixels);
    const coarse = octaves[0](column, row);
    const billow = coarse / 2 + octaves[1](column, row) / 4 + octaves[2](column, row) / 8;
    pixels[index * CHANNELS] = Math.round(billow * BYTE);
    pixels[index * CHANNELS + 1] = Math.round(coarse * BYTE);
  }
  return pixels;
}

export function noiseTexture(context: PartContext): Texture {
  const texture = new DataTexture(noisePixels(), TILE.pixels, TILE.pixels, RGFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return context.tracker.track(texture);
}

export const NOISE = /* glsl */ `
uniform sampler2D uNoise;
float fbm(vec2 p) {
  return texture2D(uNoise, p * ${glslFloat(1 / TILE.cells, 4)}).r;
}
float noise(vec2 p) {
  return texture2D(uNoise, p * ${glslFloat(1 / TILE.cells, 4)}).g;
}
`;
