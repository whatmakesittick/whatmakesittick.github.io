import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
} from 'three';
import { FULL_TURN, clamp, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { NOISE_TILE } from '../constants';

const SEED = 20270802;
const OCTAVES = [4, 8, 16, 32, 64] as const;
const FADE = 0.55;
const GRAIN_CELLS = 48;
const SWING = 1.35;
const SLOPE = 14;
const ROWS_AT_ONCE = 16;
const CHANNELS = 4;
const WHITE = 255;

type Field = (u: number, v: number) => number;

const eased = (share: number) => share * share * share * (share * (share * 6 - 15) + 10);

function gradientField(cells: number, random: Random): Field {
  const turns = Float32Array.from({ length: cells * cells }, () => random() * FULL_TURN);
  const [east, south] = [turns.map(Math.cos), turns.map(Math.sin)];
  const corner = (column: number, row: number, x: number, y: number) => {
    const at = (row % cells) * cells + (column % cells);
    return east[at] * (x - column) + south[at] * (y - row);
  };
  return (u, v) => {
    const [x, y] = [u * cells, v * cells];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [across, down] = [eased(x - column), eased(y - row)];
    return lerp(
      lerp(corner(column, row, x, y), corner(column + 1, row, x, y), across),
      lerp(corner(column, row + 1, x, y), corner(column + 1, row + 1, x, y), across),
      down,
    );
  };
}

export interface Noise {
  readonly texture: DataTexture;
  at(x: number, y: number): number;
}

export function* noiseTile(): Steps<Noise> {
  const random = seededRandom(SEED);
  const fields = OCTAVES.map((cells) => gradientField(cells, random));
  const grain = gradientField(GRAIN_CELLS, random);
  const count = NOISE_TILE * NOISE_TILE;
  const [heights, grains] = [new Float32Array(count), new Float32Array(count)];
  for (let index = 0; index < count; index += 1) {
    const [u, v] = [(index % NOISE_TILE) / NOISE_TILE, Math.floor(index / NOISE_TILE) / NOISE_TILE];
    heights[index] = fields.reduce((sum, field, octave) => sum + field(u, v) * FADE ** octave, 0);
    grains[index] = grain(u, v);
    if (index % (NOISE_TILE * ROWS_AT_ONCE) === 0) yield;
  }
  const wrap = (value: number) => value & (NOISE_TILE - 1);
  const height = (column: number, row: number) => heights[wrap(row) * NOISE_TILE + wrap(column)];
  const byte = (value: number) => Math.round(clamp(value + 0.5, 0, 1) * WHITE);
  const pixels = new Uint8Array(count * CHANNELS);
  for (let index = 0; index < count; index += 1) {
    if (index % (NOISE_TILE * ROWS_AT_ONCE) === 0) yield;
    const [column, row] = [index % NOISE_TILE, Math.floor(index / NOISE_TILE)];
    const east = height(column + 1, row) - height(column - 1, row);
    const south = height(column, row + 1) - height(column, row - 1);
    const values = [east * SLOPE * 0.25, south * SLOPE * 0.25, heights[index], grains[index]];
    values.forEach((value, channel) => {
      pixels[index * CHANNELS + channel] = byte(channel < 2 ? value : (value * SWING) / 2);
    });
  }
  const texture = new DataTexture(pixels, NOISE_TILE, NOISE_TILE, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  return {
    texture,
    at(x, y) {
      const [column, row] = [Math.floor(x), Math.floor(y)];
      const [across, down] = [x - column, y - row];
      return lerp(
        lerp(height(column, row), height(column + 1, row), across),
        lerp(height(column, row + 1), height(column + 1, row + 1), across),
        down,
      );
    },
  };
}
