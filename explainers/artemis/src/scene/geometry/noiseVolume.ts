import { Data3DTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';

interface Octaves {
  readonly seed: number;
  readonly period: number;
  readonly octaves: number;
  readonly gain: number;
  readonly ridged?: boolean;
}

const SIZE = { software: 32, full: 64 } as const;
const CHANNELS = 4;
const BYTE = 255;
const CONTRAST = 1.35;

const BILLOWS: Octaves = { seed: 40, period: 4, octaves: 4, gain: 0.58 };
const PLATES: Octaves = { seed: 71, period: 4, octaves: 4, gain: 0.5 };
const STREAKS: Octaves = { seed: 113, period: 5, octaves: 3, gain: 0.6, ridged: true };
const GRAIN: Octaves = { seed: 157, period: 13, octaves: 2, gain: 0.7 };

interface Axis {
  readonly low: Uint8Array;
  readonly high: Uint8Array;
  readonly share: Float32Array;
}

function axisOf(size: number, period: number): Axis {
  const at = Array.from({ length: size }, (_, index) => (index * period) / size);
  return {
    low: Uint8Array.from(at, (place) => Math.floor(place)),
    high: Uint8Array.from(at, (place) => (Math.floor(place) + 1) % period),
    share: Float32Array.from(at, (place) => {
      const rest = place - Math.floor(place);
      return rest * rest * (3 - 2 * rest);
    }),
  };
}

function* addOctave(
  values: Float32Array,
  size: number,
  { seed, period, ridged }: Octaves,
  weight: number,
): Steps<void> {
  const random = seededRandom(seed);
  const lattice = Float32Array.from({ length: period ** 3 }, () => random() * 2 - 1);
  const { low, high, share } = axisOf(size, period);
  const plane = new Float32Array(period * period);
  const row = new Float32Array(period);
  for (let z = 0; z < size; z += 1) {
    const [under, over, lift] = [low[z] * period * period, high[z] * period * period, share[z]];
    for (let at = 0; at < plane.length; at += 1)
      plane[at] = lattice[under + at] * (1 - lift) + lattice[over + at] * lift;
    for (let y = 0; y < size; y += 1) {
      const [near, far, side] = [low[y] * period, high[y] * period, share[y]];
      for (let at = 0; at < period; at += 1)
        row[at] = plane[near + at] * (1 - side) + plane[far + at] * side;
      const start = (z * size + y) * size;
      for (let x = 0; x < size; x += 1) {
        const value = row[low[x]] * (1 - share[x]) + row[high[x]] * share[x];
        values[start + x] += weight * (ridged ? 1 - 2 * Math.abs(value) : value);
      }
    }
    if (z % (size / 4) === 0) yield;
  }
}

function* addNoise(pixels: Uint8Array, size: number, channel: number, noise: Octaves): Steps<void> {
  const values = new Float32Array(size ** 3);
  let weight = 1;
  let total = 0;
  for (let octave = 0; octave < noise.octaves; octave += 1) {
    const layer = { ...noise, seed: noise.seed + octave, period: noise.period * 2 ** octave };
    yield* addOctave(values, size, layer, weight);
    total += weight;
    weight *= noise.gain;
  }
  const toByte = (value: number) => (0.5 + (0.5 * CONTRAST * value) / total) * BYTE;
  for (let at = 0; at < values.length; at += 1)
    pixels[at * CHANNELS + channel] = Math.min(BYTE, Math.max(0, toByte(values[at])));
  yield;
}

export function* noiseVolume(software: boolean): Steps<Data3DTexture> {
  const size = software ? SIZE.software : SIZE.full;
  const pixels = new Uint8Array(size ** 3 * CHANNELS);
  for (const [channel, noise] of [BILLOWS, PLATES, STREAKS, GRAIN].entries())
    yield* addNoise(pixels, size, channel, noise);
  const texture = new Data3DTexture(pixels, size, size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
