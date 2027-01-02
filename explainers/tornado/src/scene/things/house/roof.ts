import type { Random } from '@core/random';
import type { Point } from '../../../ids';
import { HOUSE } from '../../../model';
import type { Plank } from '../planks';
import { HALF_X, HALF_Z, PITCH, PLATE_M, SLOPE_M, TONES } from './pieces';
import type { Pieces } from './pieces';

const ROW_M = 0.147;
const STRIP_M = 0.99;
const LIFT = { deck: 0.0, felt: 0.014, strip: 0.032 } as const;
const OVER_M = HOUSE.eavesM;
const TRUSSES = 17;
const RAFTER_DROP_M = 0.37;
const WOOL_M = [2.7, 2.2] as const;
const SIDES = [-1, 1] as const;

function onSlope(side: number, x: number, down: number, above: number): Point {
  return [
    x,
    HOUSE.ridgeM - down * Math.sin(PITCH) + above * Math.cos(PITCH),
    side * (down * Math.cos(PITCH) + above * Math.sin(PITCH)),
  ];
}

function beam(
  from: Point,
  to: Point,
  wide: number,
  deep: number,
): Pick<Plank, 'at' | 'size' | 'tilt'> {
  const [up, along] = [to[1] - from[1], to[2] - from[2]];
  return {
    at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    size: [wide, deep, Math.hypot(up, along)],
    tilt: [-Math.atan2(up, along), 0, 0],
  };
}

export function buildRoof(planks: Plank[], pieces: Pieces, random: Random): void {
  const long = 2 * (HALF_X + OVER_M);
  const edge = -HALF_X - OVER_M;
  const strips = Math.ceil(long / STRIP_M);
  const rows = Math.floor(SLOPE_M / ROW_M);
  SIDES.forEach((side) => {
    for (let row = 0; row <= rows; row += 1) {
      const down = SLOPE_M - (row + 0.5) * ROW_M + 0.03;
      const shift = (row % 3) * 0.33;
      for (let strip = 0; strip <= strips; strip += 1) {
        const from = Math.max(edge, edge + strip * STRIP_M - shift);
        const to = Math.min(-edge, edge + (strip + 1) * STRIP_M - shift);
        if (to - from < 0.05) continue;
        const at = onSlope(side, (from + to) / 2, Math.max(down, 0.06), LIFT.strip);
        const near = onSlope(
          side,
          at[0] + (random() - 0.5) * 0.9,
          down + (random() - 0.5) * 0.5,
          0.1,
        );
        planks.push({
          stuff: 'shingle',
          tone: TONES.shingle,
          piece: pieces.soonest(pieces.nearest('shingles', near), pieces.nearest('deck', at)),
          at,
          size: [to - from - 0.006, 0.009, ROW_M * 1.55],
          tilt: [side * (PITCH - 0.045), 0, 0],
        });
      }
    }
    sheathing(planks, pieces, side);
    edges(planks, pieces, side);
  });
  for (let cap = 0; cap * 0.3 < long; cap += 1)
    SIDES.forEach((side) =>
      planks.push({
        stuff: 'shingle',
        tone: TONES.shingle,
        piece: pieces.soonest(
          pieces.nearest('shingles', onSlope(side, edge + cap * 0.3, 0.7, 0.1)),
          pieces.nearest('deck', onSlope(side, edge + cap * 0.3, 0.7, 0)),
        ),
        at: onSlope(side, edge + (cap + 0.5) * 0.3, 0.07, LIFT.strip + 0.02),
        size: [0.31, 0.012, 0.17],
        tilt: [side * PITCH, 0, 0],
      }),
    );
  trusses(planks, pieces, random);
  gables(planks, pieces);
  pipes(planks, pieces);
}

function sheathing(planks: Plank[], pieces: Pieces, side: number): void {
  const long = 2 * (HALF_X + OVER_M);
  const [columns, rows] = [10, 4];
  const [wide, deep] = [long / columns, SLOPE_M / rows];
  for (let sheet = 0; sheet < columns * rows; sheet += 1) {
    const x = -long / 2 + ((sheet % columns) + 0.5) * wide;
    const down = (Math.floor(sheet / columns) + 0.5) * deep;
    const at = onSlope(side, x, down, LIFT.deck);
    const piece = pieces.nearest('deck', at);
    planks.push({
      stuff: 'board',
      tone: TONES.board,
      piece,
      at,
      size: [wide - 0.006, 0.014, deep - 0.006],
      tilt: [side * PITCH, 0, 0],
      loose: 0.6,
    });
    planks.push({
      stuff: 'felt',
      tone: TONES.felt,
      piece,
      at: onSlope(side, x, down, LIFT.felt),
      size: [wide + 0.02, 0.003, deep + 0.02],
      tilt: [side * PITCH, 0, 0],
    });
  }
}

function edges(planks: Plank[], pieces: Pieces, side: number): void {
  const long = 2 * (HALF_X + OVER_M);
  const parts = 5;
  const wide = long / parts;
  for (let part = 0; part < parts; part += 1) {
    const x = -long / 2 + (part + 0.5) * wide;
    const low = onSlope(side, x, SLOPE_M, 0);
    const piece = pieces.nearest('deck', onSlope(side, x, SLOPE_M * 0.75, 0));
    planks.push(
      {
        stuff: 'paint',
        tone: TONES.trim,
        piece,
        at: [x, low[1] - 0.09, low[2] - side * 0.01],
        size: [wide, 0.17, 0.025],
      },
      {
        stuff: 'paint',
        tone: TONES.trim,
        piece,
        at: [x, low[1] - 0.16, side * (HALF_Z + OVER_M / 2 + 0.03)],
        size: [wide, 0.012, OVER_M],
      },
    );
  }
  SIDES.forEach((east) => {
    const x = east * (HALF_X + OVER_M);
    [0.25, 0.75].forEach((share) =>
      planks.push({
        stuff: 'paint',
        tone: TONES.trim,
        piece: pieces.nearest('deck', onSlope(side, x - east, SLOPE_M * share, 0)),
        at: onSlope(side, x, SLOPE_M * share, -0.07),
        size: [0.03, 0.17, SLOPE_M / 2],
        tilt: [side * PITCH, 0, 0],
      }),
    );
  });
}

function trusses(planks: Plank[], pieces: Pieces, random: Random): void {
  const [eaves, ridge] = [PLATE_M + 0.02, HOUSE.ridgeM - 0.1];
  const chord = 0.09;
  for (let n = 0; n < TRUSSES; n += 1) {
    const x = -HALF_X + 0.6 + ((2 * HALF_X - 1.2) * n) / (TRUSSES - 1);
    const piece = pieces.nearest('truss', [x, PLATE_M + 1.2, 0]);
    const wood = (from: Point, to: Point, deep = chord, leaves = 0) =>
      planks.push({
        stuff: 'wood',
        tone: random() < 0.3 ? TONES.paleWood : TONES.pine,
        piece: random() < leaves ? pieces.nearest('deck', to) : piece,
        ...beam(from, to, 0.045, deep),
        inside: true,
        loose: 0.35,
      });
    wood([x, eaves, -HALF_Z + 0.25], [x, eaves, HALF_Z - 0.25]);
    SIDES.forEach((side) => {
      const half: Point = [
        x,
        (ridge + PLATE_M - RAFTER_DROP_M) / 2,
        (side * (HALF_Z + OVER_M - 0.04)) / 2,
      ];
      wood([x, ridge, 0], half, chord, 0.28);
      wood(half, [x, PLATE_M - RAFTER_DROP_M, side * (HALF_Z + OVER_M - 0.04)], chord, 0.12);
      wood([x, eaves, side * 1.35], [x, ridge, 0], 0.07, 0.35);
      wood([x, eaves, side * 1.35], [x, ridge - 1.2, side * 2.05], 0.07, 0.3);
    });
    const gap = (2 * HALF_X - 1.2) / (TRUSSES - 1);
    [-1, 0, 1].forEach((part) => {
      const z = part * 2.75;
      planks.push({
        stuff: 'plaster',
        tone: TONES.white,
        piece,
        at: [x, eaves - 0.07, z],
        size: [gap, 0.014, 2.74],
        inside: true,
      });
      if (n === TRUSSES - 1) return;
      const long = WOOL_M[Math.abs(part)];
      planks.push({
        stuff: 'wool',
        tone: TONES.wool,
        piece: random() < 0.5 ? piece : pieces.nearest('deck', [x, 4, z]),
        at: [x + gap / 2, eaves + 0.07, part * (WOOL_M[0] + long) * 0.5],
        size: [gap - 0.05, 0.17, long],
        inside: true,
        loose: 1,
      });
    });
  }
}

function gables(planks: Plank[], pieces: Pieces): void {
  const rows = 15;
  const high = HOUSE.ridgeM - PLATE_M - 0.1;
  SIDES.forEach((east) => {
    const piece = pieces.nearest('gable', [east * HALF_X, PLATE_M + 1, 0]);
    for (let row = 0; row < rows; row += 1) {
      const up = (row + 0.5) / rows;
      const half = HALF_Z * (1 - up) + 0.24;
      const y = PLATE_M + up * high;
      planks.push({
        stuff: 'siding',
        tone: TONES.siding,
        piece,
        at: [east * (HALF_X + 0.072), y, 0],
        size: [0.012, high / rows + 0.012, 2 * half],
        tilt: [0, 0, east * 0.075],
        gable: true,
      });
      if (row % 3 === 1)
        planks.push({
          stuff: 'board',
          tone: TONES.board,
          piece,
          at: [east * (HALF_X + 0.04), y, 0],
          size: [0.012, (3 * high) / rows, 2 * half + 0.5],
          loose: 0.6,
          gable: true,
        });
    }
    for (let slat = 0; slat < 7; slat += 1)
      planks.push({
        stuff: 'paint',
        tone: TONES.trim,
        piece,
        at: [east * (HALF_X + 0.1), PLATE_M + 1.05 + slat * 0.085, 0],
        size: [0.03, 0.06, 0.55],
        tilt: [0, 0, east * 0.6],
      });
    SIDES.forEach((south) =>
      planks.push({
        stuff: 'paint',
        tone: TONES.trim,
        piece,
        at: [east * (HALF_X + 0.11), PLATE_M + 1.3, south * 0.31],
        size: [0.03, 0.72, 0.08],
      }),
    );
  });
}

function pipes(planks: Plank[], pieces: Pieces): void {
  const put = (x: number, down: number, side: number, high: number, wide: number) => {
    const at = onSlope(side, x, down, 0);
    planks.push({
      stuff: 'metal',
      tone: TONES.dull,
      piece: pieces.nearest('deck', at),
      at: [at[0], at[1] + high / 2, at[2]],
      size: [wide, high, wide],
    });
  };
  put(1.5, 1.6, 1, 0.5, 0.09);
  put(3.9, 1.1, -1, 0.9, 0.11);
  put(-4.6, 1.3, 1, 0.34, 0.34);
}
