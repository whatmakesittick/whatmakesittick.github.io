import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';

const SIZE = 256;
const CHANNELS = 4;
const BYTE = 255;
const SEED = 1440;
const LONGEST = 5.5;
const SHORTEST = 90;
const DOWNWIND = 0.35;
const SPREAD = 0.22;
const ANISOTROPY = 8;

type Complex = readonly [real: Float32Array, imaginary: Float32Array];

function transform(real: Float32Array, imaginary: Float32Array, start: number, step: number): void {
  for (let index = 1, mirror = 0; index < SIZE; index += 1) {
    let bit = SIZE >> 1;
    for (; mirror & bit; bit >>= 1) mirror ^= bit;
    mirror ^= bit;
    if (index >= mirror) continue;
    const [a, b] = [start + index * step, start + mirror * step];
    [real[a], real[b]] = [real[b], real[a]];
    [imaginary[a], imaginary[b]] = [imaginary[b], imaginary[a]];
  }
  for (let length = 2; length <= SIZE; length *= 2) {
    const angle = FULL_TURN / length;
    const half = length / 2;
    for (let offset = 0; offset < half; offset += 1) {
      const [cosine, sine] = [Math.cos(angle * offset), Math.sin(angle * offset)];
      for (let block = offset; block < SIZE; block += length) {
        const a = start + block * step;
        const b = a + half * step;
        const re = real[b] * cosine - imaginary[b] * sine;
        const im = real[b] * sine + imaginary[b] * cosine;
        real[b] = real[a] - re;
        imaginary[b] = imaginary[a] - im;
        real[a] += re;
        imaginary[a] += im;
      }
    }
  }
}

function toSpace([real, imaginary]: Complex): Float32Array {
  for (let row = 0; row < SIZE; row += 1) transform(real, imaginary, row * SIZE, 1);
  for (let column = 0; column < SIZE; column += 1) transform(real, imaginary, column, SIZE);
  return real;
}

function gaussian(random: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(FULL_TURN * random());
}

function blank(): Complex {
  return [new Float32Array(SIZE * SIZE), new Float32Array(SIZE * SIZE)];
}

function strengthOf(x: number, y: number): number {
  const length = Math.hypot(x, y);
  if (length === 0) return 0;
  const along = (x * Math.cos(DOWNWIND) + y * Math.sin(DOWNWIND)) / length;
  const spectrum = Math.exp(-((LONGEST / length) ** 2)) / length ** 4;
  const fading = Math.exp(-((length / SHORTEST) ** 2));
  return Math.sqrt(spectrum * fading * (SPREAD + (1 - SPREAD) * along * along));
}

function spectra(): { height: Complex; across: Complex; along: Complex } {
  const random = seededRandom(SEED);
  const [height, across, along] = [blank(), blank(), blank()];
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const x = column < SIZE / 2 ? column : column - SIZE;
      const y = row < SIZE / 2 ? row : row - SIZE;
      const at = row * SIZE + column;
      const strength = strengthOf(x, y);
      const [re, im] = [gaussian(random) * strength, gaussian(random) * strength];
      height[0][at] = re;
      height[1][at] = im;
      across[0][at] = -im * x;
      across[1][at] = re * x;
      along[0][at] = -im * y;
      along[1][at] = re * y;
    }
  }
  return { height, across, along };
}

function spreadOf(values: Float32Array): number {
  return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length);
}

function write(pixels: Uint8Array, channel: number, values: Float32Array, reach: number): void {
  const scale = 1 / (reach * spreadOf(values));
  values.forEach((value, at) => {
    const byte = (0.5 + 0.5 * value * scale) * BYTE;
    pixels[at * CHANNELS + channel] = Math.min(BYTE, Math.max(0, byte));
  });
}

const REACH = 3.4;

export function* oceanTile(): Steps<DataTexture> {
  const { height, across, along } = spectra();
  yield;
  const pixels = new Uint8Array(SIZE * SIZE * CHANNELS).fill(BYTE);
  for (const [channel, field] of [across, along, height].entries()) {
    write(pixels, channel, toSpace(field), REACH);
    yield;
  }
  const texture = new DataTexture(pixels, SIZE, SIZE);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}
