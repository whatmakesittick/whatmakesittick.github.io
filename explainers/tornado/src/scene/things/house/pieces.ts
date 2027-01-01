import type { PieceKind, Point } from '../../../ids';
import { HOUSE, HOUSE_PIECES } from '../../../model';
import type { HousePiece } from '../../../model';

export const STILL = 0;

const STANDS: HousePiece = {
  kind: 'deck',
  at: [0, 0, 0],
  size: [1, 1, 1],
  tilt: [0, 0, 0],
  failsKmh: 1e6,
  landsM: 0,
  asideM: 0,
  hopM: 0,
  turns: 0,
};

export type Loose = Pick<HousePiece, 'at' | 'failsKmh'> & Partial<HousePiece>;

export class Pieces {
  readonly list: HousePiece[] = [STANDS, ...HOUSE_PIECES];

  nearest(kind: PieceKind, [x, y, z]: Point): number {
    let found = STILL;
    let least = Infinity;
    HOUSE_PIECES.forEach((piece, index) => {
      if (piece.kind !== kind) return;
      const away = Math.hypot(piece.at[0] - x, piece.at[1] - y, piece.at[2] - z);
      if (away >= least) return;
      least = away;
      found = index + 1;
    });
    return found;
  }

  add(loose: Loose): number {
    return this.list.push({ ...STANDS, landsM: 12, hopM: 1, turns: 1, ...loose }) - 1;
  }

  restOf = (piece: number): Point => this.list[piece].at;
}

export const FLOOR_M = HOUSE.slabM;
export const PLATE_M = HOUSE.slabM + HOUSE.wallM;
export const HALF_X = HOUSE.lengthM / 2;
export const HALF_Z = HOUSE.depthM / 2;
export const PITCH = Math.atan2(HOUSE.ridgeM - PLATE_M, HALF_Z);
export const SLOPE_M = (HALF_Z + HOUSE.eavesM) / Math.cos(PITCH);

export const TONES = {
  siding: '#d9d4c6',
  trim: '#eeece4',
  pine: '#b98f5c',
  paleWood: '#caa878',
  board: '#a98552',
  shingle: '#625a52',
  felt: '#2f2e2f',
  plaster: '#e3ddd0',
  blueRoom: '#b9c8cd',
  yellowRoom: '#dccf9f',
  greenRoom: '#b7c0a4',
  wool: '#d98f95',
  yellowWool: '#d8b653',
  concrete: '#9f9b93',
  brick: '#8a4b3a',
  metal: '#d6d6d2',
  dull: '#85888a',
  door: '#7c2a22',
  tile: '#c6c2b6',
  carpet: '#8f8473',
  oak: '#7d5533',
  white: '#e9e9e6',
  rust: '#7a4a2d',
  sofa: '#3f5266',
  quilt: '#a5533f',
  grey: '#7f7a70',
} as const;

export type Tone = keyof typeof TONES;
