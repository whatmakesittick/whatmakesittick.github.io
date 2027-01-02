import type { Random } from '@core/random';
import { HOUSE } from '../../../model';
import type { Point } from '../../../ids';
import type { Plank, Stuff } from '../planks';
import { FLOOR_M, HALF_X, HALF_Z, PLATE_M, STILL, TONES } from './pieces';
import type { Pieces, Tone } from './pieces';

type Put = (
  stuff: Stuff,
  tone: Tone,
  piece: number,
  at: Point,
  size: Point,
  more?: Partial<Plank>,
) => void;

const SIDES = [-1, 1] as const;
const INSIDE = { inside: true } as const;

export function buildFittings(planks: Plank[], pieces: Pieces, random: Random): void {
  const put: Put = (stuff, tone, piece, at, size, more) =>
    planks.push({ stuff, tone: TONES[tone], piece, at, size, ...more });
  floor(put);
  porch(put, pieces);
  garageDoor(put, pieces);
  frontDoor(put, pieces);
  chimney(put, pieces, random);
  gutters(put, pieces);
  rooms(put, pieces);
  outside(put, pieces);
}

function floor(put: Put): void {
  const low = FLOOR_M / 2 - 0.06;
  put('concrete', 'concrete', STILL, [0, low, 0], [12.16, FLOOR_M + 0.1, 8.56]);
  const top = FLOOR_M + 0.005;
  put('tile', 'tile', STILL, [1.3, top, -1.2], [2.2, 0.012, 2.2], INSIDE);
  put('tile', 'yellowRoom', STILL, [4.2, top, -1.8], [3.5, 0.011, 4.5], INSIDE);
  put('cloth', 'carpet', STILL, [1.7, top, 2.4], [8.4, 0.014, 3.5], INSIDE);
  put('cloth', 'greenRoom', STILL, [-1.2, top, -1.8], [2.6, 0.013, 4.5], INSIDE);
  for (let bolt = 0; bolt < 14; bolt += 1)
    SIDES.forEach((side) =>
      put(
        'metal',
        'rust',
        STILL,
        [-5.7 + bolt * 0.87, FLOOR_M + 0.03, side * 4.16],
        [0.03, 0.09, 0.03],
      ),
    );
  const stub = (x: number, z: number, high: number) =>
    put('metal', 'white', STILL, [x, FLOOR_M + high / 2, z], [0.09, high, 0.09], INSIDE);
  stub(0.6, -1.9, 0.35);
  stub(1.9, -0.6, 0.2);
  stub(5.3, -3.6, 0.4);
  stub(-3.2, -3.4, 0.5);
}

function porch(put: Put, pieces: Pieces): void {
  const piece = pieces.nearest('porch', [2.7, PLATE_M, HALF_Z + 1]);
  const [x, near, far] = [2.7, HALF_Z + 0.12, HALF_Z + 2.15];
  const middle = (near + far) / 2;
  put('concrete', 'concrete', STILL, [x, 0.07, middle], [3.4, 0.26, 2.2]);
  put('concrete', 'concrete', STILL, [x + 0.1, 0.0, far + 0.3], [1.3, 0.16, 0.36]);
  put('wood', 'trim', piece, [x, 2.6, middle], [3.5, 0.05, 2.3], { stuff: 'paint' });
  const pitch = 0.2;
  for (let row = 0; row < 15; row += 1)
    put(
      'shingle',
      'shingle',
      piece,
      [x, 2.74 + 0.235 - row * 0.03, near + row * 0.16],
      [3.7, 0.014, 0.24],
      { tilt: [pitch - 0.05, 0, 0] },
    );
  put('paint', 'trim', piece, [x, 2.52, far - 0.08], [3.5, 0.2, 0.1]);
  SIDES.forEach((side) => {
    put('paint', 'trim', piece, [x + side * 1.72, 2.68, middle], [0.05, 0.26, 2.3], {
      tilt: [pitch * 0.6, 0, 0],
    });
    put('paint', 'trim', piece, [x + side * 1.62, 1.35, far - 0.08], [0.11, 2.3, 0.11]);
    put('paint', 'trim', piece, [x + side * 1.62, 1.1, middle], [0.05, 0.06, 2]);
    put('paint', 'trim', piece, [x + side * 1.62, 0.42, middle], [0.05, 0.05, 2]);
    for (let bar = 0; bar < 13; bar += 1)
      put(
        'paint',
        'trim',
        piece,
        [x + side * 1.62, 0.76, near + 0.1 + bar * 0.15],
        [0.03, 0.66, 0.03],
      );
  });
  put('paint', 'trim', piece, [x - 1.1, 1.1, far - 0.08], [1, 0.06, 0.05]);
  put('paint', 'trim', piece, [x - 1.1, 0.42, far - 0.08], [1, 0.05, 0.05]);
  for (let bar = 0; bar < 7; bar += 1)
    put('paint', 'trim', piece, [x - 1.54 + bar * 0.15, 0.76, far - 0.08], [0.03, 0.66, 0.03]);
  put('wood', 'oak', piece, [x + 1.15, 0.62, near + 0.6], [0.5, 0.05, 0.5]);
  put('wood', 'oak', piece, [x + 1.15, 0.95, near + 0.34], [0.5, 0.66, 0.05], {
    tilt: [-0.2, 0, 0],
  });
}

function garageDoor(put: Put, pieces: Pieces): void {
  const piece = pieces.nearest('garageDoor', [-4.2, 1.3, HALF_Z]);
  const high = 0.55;
  for (let row = 0; row < 4; row += 1) {
    const up = FLOOR_M + (row + 0.5) * high;
    put('paint', 'white', piece, [-4.2, up, HALF_Z + 0.02], [2.8, high - 0.012, 0.045], {
      loose: 0.45,
    });
    for (let column = 0; column < 4; column += 1) {
      const x = -4.2 + (column - 1.5) * 0.69;
      const glazed = row === 3;
      put(
        glazed ? 'glass' : 'paint',
        'trim',
        piece,
        [x, up, HALF_Z + 0.048],
        [0.56, high - 0.22, 0.012],
        { loose: 0.45 },
      );
    }
  }
}

function frontDoor(put: Put, pieces: Pieces): void {
  const piece = pieces.nearest('outerWall', [2.4, 1.5, HALF_Z]);
  put('paint', 'door', piece, [2.8, 1.31, HALF_Z + 0.03], [0.92, 2.1, 0.045]);
  SIDES.forEach((side) =>
    [0.75, 1.85].forEach((up) =>
      put('paint', 'door', piece, [2.8 + side * 0.21, up, HALF_Z + 0.058], [0.28, 0.72, 0.014]),
    ),
  );
  put('metal', 'metal', piece, [3.15, 1.25, HALF_Z + 0.08], [0.06, 0.06, 0.06]);
  put('paint', 'grey', piece, [-4.15, 1.31, -HALF_Z - 0.03], [0.92, 2.1, 0.045]);
}

function chimney(put: Put, pieces: Pieces, random: Random): void {
  const piece = pieces.nearest('chimney', [-2.4, HOUSE.ridgeM, -0.9]);
  const [low, high, half] = [HOUSE.ridgeM - 0.9, HOUSE.ridgeM + 0.95, 0.35];
  const courses = 9;
  const tall = (high - low) / courses;
  for (let course = 0; course < courses; course += 1)
    SIDES.forEach((side) => {
      const up = low + (course + 0.5) * tall;
      const wide = 2 * half;
      const loose = { loose: 0.55 + 0.45 * random() };
      put(
        'brick',
        'brick',
        piece,
        [-2.4, up, -0.9 + side * (half - 0.05)],
        [wide, tall, 0.1],
        loose,
      );
      put(
        'brick',
        'brick',
        piece,
        [-2.4 + side * (half - 0.05), up, -0.9],
        [0.1, tall, wide - 0.2],
        loose,
      );
    });
  put('concrete', 'concrete', piece, [-2.4, high + 0.05, -0.9], [0.86, 0.1, 0.86]);
  put('metal', 'rust', piece, [-2.4, high + 0.2, -0.9], [0.24, 0.3, 0.24]);
}

function gutters(put: Put, pieces: Pieces): void {
  SIDES.forEach((side) => {
    const z = side * (HALF_Z + HOUSE.eavesM + 0.05);
    const piece = pieces.nearest('gutter', [0, PLATE_M, z]);
    for (let part = 0; part < 4; part += 1)
      put('metal', 'metal', piece, [-4.87 + part * 3.25, 2.56, z], [3.24, 0.12, 0.13], {
        loose: 0.5,
      });
    SIDES.forEach((east) => {
      put('metal', 'metal', piece, [east * 6.05, 1.32, side * (HALF_Z + 0.13)], [0.07, 2.2, 0.06]);
      put(
        'metal',
        'metal',
        piece,
        [east * 6.05, 2.46, side * (HALF_Z + 0.33)],
        [0.07, 0.06, 0.48],
        {
          tilt: [side * 0.35, 0, 0],
        },
      );
    });
  });
}

function rooms(put: Put, pieces: Pieces): void {
  const near = (x: number, z: number) => pieces.nearest('innerWall', [x, 1.5, z]);
  const box = (stuff: Stuff, tone: Tone, at: Point, size: Point, piece = near(at[0], at[2])) =>
    put(stuff, tone, piece, [at[0], FLOOR_M + at[1], at[2]], size, INSIDE);
  box('paint', 'white', [5.4, 0.9, -0.2], [0.75, 1.8, 0.7]);
  box('paint', 'white', [5.5, 0.45, -1.5], [0.65, 0.9, 0.7]);
  box('wood', 'oak', [5.5, 0.43, -2.6], [0.6, 0.86, 1.4]);
  box('tile', 'grey', [5.5, 0.89, -2.6], [0.64, 0.05, 1.5]);
  box('wood', 'oak', [5.6, 1.85, -2.2], [0.34, 0.7, 2.2]);
  box('wood', 'oak', [3.7, 0.72, -2.7], [1.3, 0.05, 0.9]);
  [-0.55, 0.55].forEach((off) => box('wood', 'oak', [3.7 + off, 0.35, -2.7], [0.07, 0.7, 0.8]));
  box('cloth', 'sofa', [0.6, 0.25, 1.2], [2.1, 0.42, 0.9]);
  box('cloth', 'sofa', [0.6, 0.62, 0.85], [2.1, 0.5, 0.25]);
  box('cloth', 'sofa', [-0.4, 0.4, 1.2], [0.25, 0.6, 0.9]);
  box('cloth', 'sofa', [1.6, 0.4, 1.2], [0.25, 0.6, 0.9]);
  box('wood', 'oak', [5.6, 0.9, 1.3], [0.35, 1.8, 1]);
  box('cloth', 'white', [-1.4, 0.45, -3.1], [1.5, 0.25, 2]);
  box('cloth', 'quilt', [-1.4, 0.6, -2.8], [1.55, 0.06, 1.5]);
  box('wood', 'oak', [-1.4, 0.55, -4], [1.6, 1, 0.06]);
  box('wood', 'oak', [-2.3, 0.6, -0.6], [0.5, 1.2, 0.9]);
  box('metal', 'metal', [-3.1, 0.75, -3.6], [0.55, 1.5, 0.55]);
  box('wood', 'pine', [-5.6, 0.9, -1.4], [0.5, 0.06, 2.4]);
  box('wood', 'pine', [-5.7, 1.5, -1.4], [0.3, 0.04, 2.4]);
  const room = (x: number, z: number) => pieces.nearest('roomWall', [x, 1.5, z]);
  box('paint', 'white', [1.3, 0.27, -1.95], [1.6, 0.5, 0.68], room(1.3, -2.3));
  box('paint', 'white', [2.1, 0.4, -0.8], [0.5, 0.8, 0.55], room(2.4, -1));
  box('paint', 'white', [1.3, 1.02, -0.09], [0.76, 2, 0.05], room(1.3, -0.1));
  box('metal', 'metal', [1.58, 1, -0.04], [0.05, 0.05, 0.09], room(1.3, -0.1));
}

function outside(put: Put, pieces: Pieces): void {
  const cooler = pieces.add({ at: [6.9, 0.5, -1.6], failsKmh: 188, landsM: 11, hopM: 0.5 });
  put('metal', 'grey', cooler, [6.9, 0.45, -1.6], [0.8, 0.85, 0.8], { loose: 0.3 });
  put('felt', 'felt', cooler, [6.9, 0.45, -1.19], [0.66, 0.6, 0.02], { loose: 0.3 });
  const meter = pieces.nearest('outerWall', [HALF_X, 1.5, -2.8]);
  put('metal', 'dull', meter, [HALF_X + 0.16, 1.55, -3.1], [0.16, 0.42, 0.28]);
  put('metal', 'dull', meter, [HALF_X + 0.12, 2.6, -3.1], [0.05, 1.7, 0.05]);
  mailbox(put, pieces);
  fence(put, pieces);
}

function mailbox(put: Put, pieces: Pieces): void {
  const [x, z] = [-7.4, 13.5];
  const piece = pieces.add({ at: [x, 0.7, z], failsKmh: 158, landsM: 9, hopM: 0.8 });
  put('wood', 'grey', piece, [x, 0.55, z], [0.1, 1.15, 0.1], { loose: 0.4 });
  put('metal', 'metal', piece, [x, 1.24, z + 0.05], [0.2, 0.24, 0.5], { loose: 0.4 });
  put('paint', 'door', piece, [x + 0.12, 1.36, z + 0.1], [0.02, 0.2, 0.05], { loose: 0.4 });
}

const FENCE = [
  { from: [13.6, 7], to: [13.6, -11] },
  { from: [13.6, -11], to: [-13, -11] },
] as const;
const FENCE_GAP_M = 2.4;

function fence(put: Put, pieces: Pieces): void {
  FENCE.forEach(({ from, to }, run) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.round(long / FENCE_GAP_M);
    const alongX = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]);
    for (let n = 0; n < count; n += 1) {
      const share = (n + 0.5) / count;
      const x = from[0] + (to[0] - from[0]) * share;
      const z = from[1] + (to[1] - from[1]) * share;
      const wide = long / count;
      const failsKmh = 138 + ((n * 37 + run * 11) % 50);
      const piece = pieces.add({
        at: [x, 0.6, z],
        failsKmh,
        landsM: 5 + ((n * 13) % 9),
        hopM: 0.5,
      });
      [0.42, 0.78, 1.14].forEach((up) =>
        put('wood', 'grey', piece, [x, up, z], alongX ? [wide, 0.13, 0.03] : [0.03, 0.13, wide], {
          loose: 0.7,
        }),
      );
      const post: Point = alongX ? [x - wide / 2, 0.62, z] : [x, 0.62, z - wide / 2];
      put('wood', 'grey', n % 3 ? STILL : piece, post, [0.11, 1.32, 0.11]);
    }
  });
}
