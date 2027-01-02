import type { PieceKind, Point } from '../../../ids';
import { HOUSE, HOUSE_PIECES } from '../../../model';
import type { HousePiece } from '../../../model';

export const STILL = 0;

const STANDS: HousePiece = {
  kind: 'porch',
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

  soonest(...pieces: readonly number[]): number {
    return pieces.reduce((first, piece) =>
      this.list[piece].failsKmh < this.list[first].failsKmh ? piece : first,
    );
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
  siding: '#c9c4b6',
  trim: '#d9d7cf',
  pine: '#a08561',
  paleWood: '#ad9a7c',
  board: '#8a765b',
  shingle: '#625a52',
  felt: '#2f2e2f',
  plaster: '#cfc8ba',
  blueRoom: '#b9c8cd',
  yellowRoom: '#c9c0a6',
  greenRoom: '#b7c0a4',
  warmRoom: '#cf9a63',
  wool: '#b39190',
  yellowWool: '#b9a061',
  concrete: '#d3cfc5',
  brick: '#70473b',
  metal: '#c4c5c1',
  dull: '#85888a',
  door: '#5d211c',
  tile: '#c6c2b6',
  carpet: '#8f8473',
  oak: '#7d5533',
  white: '#d6d6d2',
  rust: '#7a4a2d',
  sofa: '#4a5763',
  quilt: '#8a5748',
  grey: '#7f7a70',
} as const;

export type Tone = keyof typeof TONES;
