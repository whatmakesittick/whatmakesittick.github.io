import { DataTexture, LinearFilter, RepeatWrapping } from 'three';
import { seededRandom } from './ribbons';

const OCTAVES = [
  { cells: 4, weight: 0.5 },
  { cells: 8, weight: 0.28 },
  { cells: 16, weight: 0.15 },
  { cells: 32, weight: 0.07 },
] as const;
const RGBA = 4;
const BYTE = 255;

function lattice(cells: number, random: () => number): Float32Array {
  return Float32Array.from({ length: cells * cells }, random);
}

function fade(share: number): number {
  return share * share * (3 - 2 * share);
}

function sample(grid: Float32Array, cells: number, u: number, v: number): number {
  const x = u * cells;
  const y = v * cells;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = fade(x - x0);
  const sy = fade(y - y0);
  const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
  const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
  return top + (bottom - top) * sy;
}

export function noiseValues(size: number): Float32Array {
  const random = seededRandom(0x51ed27);
  const grids = OCTAVES.map(({ cells }) => lattice(cells, random));
  const values = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      values[y * size + x] = OCTAVES.reduce(
        (sum, { cells, weight }, index) =>
          sum + weight * sample(grids[index], cells, x / size, y / size),
        0,
      );
    }
  }
  return values;
}

export function noiseTile(size: number): DataTexture {
  const values = noiseValues(size);
  const data = new Uint8Array(size * size * RGBA);
  values.forEach((value, index) => {
    const byte = Math.round(Math.min(1, Math.max(0, value)) * BYTE);
    data.fill(byte, index * RGBA, index * RGBA + RGBA);
  });
  const texture = new DataTexture(data, size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
