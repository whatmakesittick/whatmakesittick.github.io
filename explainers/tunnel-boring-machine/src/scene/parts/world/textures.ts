import { CanvasTexture, RepeatWrapping } from 'three';
import { clamp, lerp } from '@core/math';

type Texel = (u: number, v: number) => [number, number, number];

export const NOISE_SIZE = 128;
export const GRAIN_SIZE = 256;
const CHANNEL = 255;
const CONTRAST = 1.9;
const OCTAVES = [
  [4, 0.3],
  [8, 0.22],
  [16, 0.18],
  [32, 0.14],
  [128, 0.16],
] as const;

function lattice(x: number, y: number, period: number, seed: number): number {
  const value = Math.sin((x % period) * 127.1 + (y % period) * 311.7 + seed * 74.7) * 43_758.5453;
  return value - Math.floor(value);
}

function valueNoise(u: number, v: number, period: number, seed: number): number {
  const [x, y] = [u * period, v * period];
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [sx, sy] = [x - ix, y - iy].map((t) => t * t * (3 - 2 * t));
  const near = lerp(lattice(ix, iy, period, seed), lattice(ix + 1, iy, period, seed), sx);
  const far = lerp(lattice(ix, iy + 1, period, seed), lattice(ix + 1, iy + 1, period, seed), sx);
  return lerp(near, far, sy);
}

function octaves(u: number, v: number, seed: number): number {
  const sum = OCTAVES.reduce(
    (total, [period, weight]) => total + weight * valueNoise(u, v, period, seed),
    0,
  );
  return clamp(0.5 + (sum - 0.5) * CONTRAST, 0, 1);
}

function painted(size: number, texel: Texel): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const paint = canvas.getContext('2d');
  if (paint) {
    const image = paint.createImageData(size, size);
    for (let pixel = 0; pixel < size * size; pixel += 1) {
      const rgb = texel((pixel % size) / size, Math.floor(pixel / size) / size);
      rgb.forEach((value, channel) => (image.data[pixel * 4 + channel] = value * CHANNEL));
      image.data[pixel * 4 + 3] = CHANNEL;
    }
    paint.putImageData(image, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

export function noiseTexture(seed: number): CanvasTexture {
  return painted(NOISE_SIZE, (u, v) => [
    octaves(u, v, seed),
    octaves(u, v, seed + 1),
    octaves(u, v, seed + 2),
  ]);
}

export function grainTexture(seed: number): CanvasTexture {
  return painted(GRAIN_SIZE, (u, v) => [
    valueNoise(u, v, GRAIN_SIZE / 2, seed),
    valueNoise(u, v, GRAIN_SIZE / 4, seed + 3),
    0.5 * valueNoise(u, v, GRAIN_SIZE / 4, seed + 1) + 0.5 * valueNoise(u, v, GRAIN_SIZE, seed + 2),
  ]);
}
