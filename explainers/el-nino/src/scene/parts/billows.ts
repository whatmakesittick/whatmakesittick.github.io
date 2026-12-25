import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { clamp, lerp, wrapInto } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { Steps } from '@core/scene/pacing';

const SIZE = 256;
const CHANNELS = 4;
const BYTE = 255;
const SEED = 1998;
const ROWS_PER_SLICE = 16;
const SLOPE_GAIN = 5;
const ROUND_CELLS = [7, 15, 31] as const;
const WISP_CELLS = [5, 11, 23, 47] as const;
const FADE = 0.52;

type Field = (x: number, y: number) => number;

function eased(share: number): number {
  return share * share * (3 - 2 * share);
}

function wrappedNoise(cells: number, random: Random): Field {
  const grid = Float32Array.from({ length: cells * cells }, random);
  const at = (column: number, row: number) =>
    grid[wrapInto(row, cells) * cells + wrapInto(column, cells)];
  return (x, y) => {
    const across = x * cells;
    const along = y * cells;
    const column = Math.floor(across);
    const row = Math.floor(along);
    const share = eased(across - column);
    const near = lerp(at(column, row), at(column + 1, row), share);
    const far = lerp(at(column, row + 1), at(column + 1, row + 1), share);
    return lerp(near, far, eased(along - row));
  };
}

function layered(
  cells: readonly number[],
  octaveOf: (cells: number, random: Random) => Field,
): Field {
  const random = seededRandom(SEED + cells.length + cells[0]);
  const octaves = cells.map((count) => octaveOf(count, random));
  const total = octaves.reduce((sum, _, index) => sum + FADE ** index, 0);
  return (x, y) =>
    octaves.reduce((sum, octave, index) => sum + octave(x, y) * FADE ** index, 0) / total;
}

function wrappedDomes(cells: number, random: Random): Field {
  const spots = Float32Array.from({ length: cells * cells * 2 }, random);
  return (x, y) => {
    const across = x * cells;
    const along = y * cells;
    const column = Math.floor(across);
    const row = Math.floor(along);
    let nearest = 1;
    for (let down = -1; down <= 1; down += 1) {
      for (let right = -1; right <= 1; right += 1) {
        const at = (wrapInto(row + down, cells) * cells + wrapInto(column + right, cells)) * 2;
        const offAcross = column + right + spots[at] - across;
        const offAlong = row + down + spots[at + 1] - along;
        nearest = Math.min(nearest, offAcross * offAcross + offAlong * offAlong);
      }
    }
    return 1 - nearest;
  };
}

export function* billowTexture(): Steps<DataTexture> {
  const lumps = layered(ROUND_CELLS, wrappedDomes);
  const wisps = layered(WISP_CELLS, wrappedNoise);
  const heights = new Float32Array(SIZE * SIZE);
  const pixels = new Uint8Array(SIZE * SIZE * CHANNELS);
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const at = row * SIZE + column;
      heights[at] = lumps(column / SIZE, row / SIZE);
      pixels[at * CHANNELS + 1] = wisps(column / SIZE, row / SIZE) * BYTE;
    }
    if (row % ROWS_PER_SLICE === 0) yield;
  }
  const heightAt = (column: number, row: number) =>
    heights[wrapInto(row, SIZE) * SIZE + wrapInto(column, SIZE)];
  const toByte = (value: number) => clamp(value * SLOPE_GAIN * 0.5 + 0.5, 0, 1) * BYTE;
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const at = (row * SIZE + column) * CHANNELS;
      pixels[at] = heightAt(column, row) * BYTE;
      pixels[at + 2] = toByte(heightAt(column + 1, row) - heightAt(column - 1, row));
      pixels[at + 3] = toByte(heightAt(column, row + 1) - heightAt(column, row - 1));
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
