import { Data3DTexture, LinearFilter, LinearMipmapNearestFilter, RepeatWrapping } from 'three';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';

const SIZE = { software: 32, full: 64 } as const;
const CHANNELS = 4;
const BYTE = 255;

type Field = Float32Array;

interface Layer {
  readonly seed: number;
  readonly period: number;
  readonly weight: number;
}

const BILLOWS: readonly Layer[] = [
  { seed: 11, period: 3, weight: 0.52 },
  { seed: 12, period: 6, weight: 0.31 },
  { seed: 13, period: 12, weight: 0.17 },
];
const SWIRLS: readonly Layer[] = [
  { seed: 21, period: 4, weight: 0.55 },
  { seed: 22, period: 8, weight: 0.29 },
  { seed: 23, period: 16, weight: 0.16 },
];
const GRAIN: readonly Layer[] = [
  { seed: 31, period: 13, weight: 0.6 },
  { seed: 32, period: 27, weight: 0.4 },
];
const PLATES = { seed: 41, period: 6 } as const;
const PLATE_GAP = 0.62;
const FAR = 9;

interface Cells {
  readonly nearest: Field;
  readonly second: Field;
}

function* cells(size: number, { seed, period }: Omit<Layer, 'weight'>): Steps<Cells> {
  const random = seededRandom(seed);
  const nearest = new Float32Array(size ** 3).fill(FAR);
  const second = new Float32Array(size ** 3).fill(FAR);
  const cell = size / period;
  const wrap = (at: number) => (at + size) % size;
  for (let point = 0; point < period ** 3; point += 1) {
    const x = ((point % period) + random()) * cell;
    const y = ((Math.floor(point / period) % period) + random()) * cell;
    const z = (Math.floor(point / (period * period)) + random()) * cell;
    for (let deep = Math.ceil(z - cell); deep <= z + cell; deep += 1) {
      const plane = wrap(deep) * size;
      const farZ = ((deep - z) / cell) ** 2;
      for (let up = Math.ceil(y - cell); up <= y + cell; up += 1) {
        const farYZ = farZ + ((up - y) / cell) ** 2;
        const room = 1 - farYZ;
        if (room <= 0) continue;
        const row = (plane + wrap(up)) * size;
        const half = Math.sqrt(room) * cell;
        for (let side = Math.ceil(x - half); side <= x + half; side += 1) {
          const at = row + wrap(side);
          const far = farYZ + ((side - x) / cell) ** 2;
          if (far < nearest[at]) {
            second[at] = nearest[at];
            nearest[at] = far;
          } else if (far < second[at]) second[at] = far;
        }
      }
    }
    if (point % 64 === 63) yield;
  }
  return { nearest, second };
}

function* billows(size: number): Steps<Field> {
  const field = new Float32Array(size ** 3);
  for (const layer of BILLOWS) {
    const { nearest } = yield* cells(size, layer);
    for (let at = 0; at < field.length; at += 1)
      field[at] += layer.weight * Math.max(0, 1 - Math.sqrt(nearest[at]));
    yield;
  }
  return field;
}

function* plates(size: number): Steps<Field> {
  const { nearest, second } = yield* cells(size, PLATES);
  yield;
  return nearest.map((far, at) =>
    far >= 1 ? 1 : Math.min(1, (Math.min(1, Math.sqrt(second[at])) - Math.sqrt(far)) / PLATE_GAP),
  );
}

function* swirls(size: number, layers: readonly Layer[]): Steps<Field> {
  const field = new Float32Array(size ** 3);
  for (const { seed, period, weight } of layers) {
    const random = seededRandom(seed);
    const lattice = Float32Array.from({ length: period ** 3 }, () => random());
    const place = Float32Array.from({ length: size }, (_, index) => (index * period) / size);
    const low = Uint8Array.from(place, Math.floor);
    const share = Float32Array.from(place, (at) => {
      const rest = at - Math.floor(at);
      return rest * rest * (3 - 2 * rest);
    });
    const plane = new Float32Array(period * period);
    const row = new Float32Array(period);
    for (let z = 0; z < size; z += 1) {
      const under = low[z] * period * period;
      const over = ((low[z] + 1) % period) * period * period;
      for (let at = 0; at < plane.length; at += 1)
        plane[at] = lattice[under + at] * (1 - share[z]) + lattice[over + at] * share[z];
      for (let y = 0; y < size; y += 1) {
        const near = low[y] * period;
        const far = ((low[y] + 1) % period) * period;
        for (let at = 0; at < period; at += 1)
          row[at] = plane[near + at] * (1 - share[y]) + plane[far + at] * share[y];
        const start = (z * size + y) * size;
        for (let x = 0; x < size; x += 1)
          field[start + x] +=
            weight * (row[low[x]] * (1 - share[x]) + row[(low[x] + 1) % period] * share[x]);
      }
      if (z % 16 === 15) yield;
    }
  }
  return field;
}

function stretch(field: Field): Field {
  let low = Infinity;
  let high = -Infinity;
  for (const value of field) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return field.map((value) => (value - low) / (high - low));
}

export function* noiseVolume(software: boolean): Steps<Data3DTexture> {
  const size = software ? SIZE.software : SIZE.full;
  const pixels = new Uint8Array(size ** 3 * CHANNELS);
  const fields = [billows(size), swirls(size, SWIRLS), plates(size), swirls(size, GRAIN)];
  for (const [channel, steps] of fields.entries()) {
    const field = stretch(yield* steps);
    yield;
    for (let at = 0; at < field.length; at += 1) pixels[at * CHANNELS + channel] = field[at] * BYTE;
    yield;
  }
  const texture = new Data3DTexture(pixels, size, size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapNearestFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
