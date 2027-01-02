import { lerp, smoothstep, toRadians } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { PieceKind, Plan, Point } from '../ids';
import { HOUSE_AT } from './layout';
import { towardsBearing } from './scale';

export const HOUSE = {
  at: HOUSE_AT,
  turnDeg: 35,
  lengthM: 12,
  depthM: 8.4,
  slabM: 0.25,
  wallM: 2.6,
  ridgeM: 5.3,
  eavesM: 0.5,
} as const;

export const HOUSE_WIND_DEG = 40;

const SEED = 29;
export const FLIGHT_KMH = 14;
const SWEPT = { from: 300, to: 322, outM: 34 } as const;
const SHIFT = { from: 186, to: 196, outM: 0.9 } as const;
const THICK_M = 0.16;
const LAID_M = 0.12;

interface Fate {
  readonly fails: readonly [from: number, to: number];
  readonly lands: readonly [near: number, far: number];
  readonly hopM: number;
  readonly turns: number;
}

const FATES: Readonly<Record<PieceKind, Fate>> = {
  gutter: { fails: [108, 124], lands: [14, 30], hopM: 2.5, turns: 1.2 },
  shingles: { fails: [145, 205], lands: [24, 70], hopM: 6, turns: 3 },
  glass: { fails: [146, 153], lands: [4, 11], hopM: 0.3, turns: 1 },
  porch: { fails: [150, 155], lands: [9, 15], hopM: 2.4, turns: 1 },
  chimney: { fails: [150, 155], lands: [2.2, 3.4], hopM: 0.2, turns: 0.5 },
  garageDoor: { fails: [150, 155], lands: [3, 6], hopM: 0.2, turns: 0.5 },
  deck: { fails: [151, 192], lands: [18, 48], hopM: 5, turns: 2 },
  truss: { fails: [184, 195], lands: [16, 30], hopM: 3.2, turns: 1 },
  gable: { fails: [198, 209], lands: [8, 15], hopM: 1, turns: 0.5 },
  outerWall: { fails: [200, 211], lands: [5, 13], hopM: 0.4, turns: 0.5 },
  innerWall: { fails: [220, 231], lands: [7, 15], hopM: 0.4, turns: 0.5 },
  roomWall: { fails: [260, 273], lands: [8, 16], hopM: 0.5, turns: 0.5 },
};

const FIRST_SHINGLES = { share: 0.16, fails: [112, 126] } as const;

export interface HousePiece {
  readonly kind: PieceKind;
  readonly at: Point;
  readonly size: Point;
  readonly tilt: Point;
  readonly failsKmh: number;
  readonly landsM: number;
  readonly asideM: number;
  readonly hopM: number;
  readonly turns: number;
}

export interface PiecePlace {
  readonly at: Point;
  readonly tilt: Point;
  readonly share: number;
}

type Shape = Pick<HousePiece, 'kind' | 'at' | 'size' | 'tilt'>;

const UPRIGHT: Point = [0, 0, 0];
const HALF = { x: HOUSE.lengthM / 2, z: HOUSE.depthM / 2 } as const;
const PITCH = Math.atan2(HOUSE.ridgeM - HOUSE.slabM - HOUSE.wallM, HALF.z);
const WALL_MIDDLE = HOUSE.slabM + HOUSE.wallM / 2;

function between(random: Random, [from, to]: readonly [number, number]): number {
  return lerp(from, to, random());
}

function onRoof(kind: PieceKind, columns: number, rows: number, above: number): Shape[] {
  const slope = (HALF.z + HOUSE.eavesM) / Math.cos(PITCH);
  const wide = (HOUSE.lengthM + 2 * HOUSE.eavesM) / columns;
  const deep = slope / rows;
  return [-1, 1].flatMap((side) =>
    Array.from({ length: columns * rows }, (_, index): Shape => {
      const down = (Math.floor(index / columns) + 0.5) * deep;
      const x = -HALF.x - HOUSE.eavesM + ((index % columns) + 0.5) * wide;
      const y = HOUSE.ridgeM - down * Math.sin(PITCH) + above;
      const z = side * down * Math.cos(PITCH);
      return { kind, at: [x, y, z], size: [wide, THICK_M / 3, deep], tilt: [side * PITCH, 0, 0] };
    }),
  );
}

function wallAlongX(kind: PieceKind, z: number, from: number, to: number, parts: number): Shape[] {
  const wide = (to - from) / parts;
  return Array.from({ length: parts }, (_, index) => ({
    kind,
    at: [from + (index + 0.5) * wide, WALL_MIDDLE, z],
    size: [wide, HOUSE.wallM, THICK_M],
    tilt: UPRIGHT,
  }));
}

function wallAlongZ(kind: PieceKind, x: number, from: number, to: number, parts: number): Shape[] {
  const deep = (to - from) / parts;
  return Array.from({ length: parts }, (_, index) => ({
    kind,
    at: [x, WALL_MIDDLE, from + (index + 0.5) * deep],
    size: [THICK_M, HOUSE.wallM, deep],
    tilt: UPRIGHT,
  }));
}

function trusses(): Shape[] {
  const count = 9;
  const high = HOUSE.ridgeM - HOUSE.slabM - HOUSE.wallM;
  return Array.from({ length: count }, (_, index) => ({
    kind: 'truss',
    at: [
      lerp(-HALF.x + 0.6, HALF.x - 0.6, index / (count - 1)),
      HOUSE.slabM + HOUSE.wallM + high / 2,
      0,
    ],
    size: [0.1, high, HOUSE.depthM],
    tilt: UPRIGHT,
  }));
}

function single(kind: PieceKind, at: Point, size: Point): Shape {
  return { kind, at, size, tilt: UPRIGHT };
}

const WINDOWS = [-1.2, 1.4, 4.2] as const;
export const ROOM = { x: 1.3, z: -1.2, half: 1.1 } as const;
const GABLE_Y = HOUSE.slabM + HOUSE.wallM + 1.1;

function shapes(): readonly Shape[] {
  const front = HALF.z;
  return [
    ...[-1, 1].map((side) =>
      single(
        'gutter',
        [0, HOUSE.slabM + HOUSE.wallM - 0.1, side * (front + HOUSE.eavesM)],
        [HOUSE.lengthM, 0.12, 0.12],
      ),
    ),
    ...onRoof('shingles', 10, 4, 0.1),
    ...WINDOWS.flatMap((x) =>
      [-1, 1].map((side) =>
        single('glass', [x, WALL_MIDDLE + 0.2, side * (front + 0.06)], [1.3, 1.2, 0.05]),
      ),
    ),
    single('porch', [2.7, HOUSE.slabM + 2.4, front + 1.2], [3.2, 0.16, 2.2]),
    single('chimney', [-2.4, HOUSE.ridgeM + 0.1, -0.9], [0.7, 1.7, 0.7]),
    single('garageDoor', [-4.2, HOUSE.slabM + 1.1, front + 0.1], [2.8, 2.2, 0.08]),
    ...onRoof('deck', 5, 2, 0),
    ...trusses(),
    ...[-1, 1].map((side) =>
      single('gable', [side * HALF.x, GABLE_Y, 0], [THICK_M, 2.2, HOUSE.depthM * 0.9]),
    ),
    ...[-1, 1].flatMap((side) => wallAlongX('outerWall', side * front, -HALF.x, HALF.x, 5)),
    ...[-1, 1].flatMap((side) => wallAlongZ('outerWall', side * HALF.x, -front, front, 3)),
    ...wallAlongZ('innerWall', -2.6, -front, front, 3),
    ...wallAlongX('innerWall', 0.6, -2.6, HALF.x, 3),
    ...[-1, 1].flatMap((side) => [
      ...wallAlongX(
        'roomWall',
        ROOM.z + side * ROOM.half,
        ROOM.x - ROOM.half,
        ROOM.x + ROOM.half,
        1,
      ),
      ...wallAlongZ(
        'roomWall',
        ROOM.x + side * ROOM.half,
        ROOM.z - ROOM.half,
        ROOM.z + ROOM.half,
        1,
      ),
    ]),
  ];
}

function withFate(shape: Shape, random: Random): HousePiece {
  const { fails, lands, hopM, turns } = FATES[shape.kind];
  const isFirst = shape.kind === 'shingles' && random() < FIRST_SHINGLES.share;
  return {
    ...shape,
    failsKmh: between(random, isFirst ? FIRST_SHINGLES.fails : fails),
    landsM: between(random, lands),
    asideM: (random() - 0.5) * 7,
    hopM: hopM * (0.6 + 0.8 * random()),
    turns: turns * (random() < 0.5 ? -1 : 1),
  };
}

function pieces(): readonly HousePiece[] {
  const random = seededRandom(SEED);
  return shapes().map((shape) => withFate(shape, random));
}

export const HOUSE_PIECES: readonly HousePiece[] = pieces();

function intoHouse([x, z]: Plan): Plan {
  const turn = toRadians(HOUSE.turnDeg);
  return [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
}

export const WIND_IN_HOUSE: Plan = intoHouse(towardsBearing(HOUSE_WIND_DEG));

function shiftM(gustKmh: number): number {
  return SHIFT.outM * smoothstep(gustKmh, SHIFT.from, SHIFT.to);
}

function spin(share: number, turns: number): number {
  return turns * Math.PI * share;
}

export function placeOf(piece: HousePiece, gustKmh: number): PiecePlace {
  const share = smoothstep(gustKmh, piece.failsKmh, piece.failsKmh + FLIGHT_KMH);
  const swept = SWEPT.outM * smoothstep(gustKmh, SWEPT.from, SWEPT.to) * share;
  const along = lerp(shiftM(gustKmh), piece.landsM, share) + swept;
  const aside = piece.asideM * share;
  const [windX, windZ] = WIND_IN_HOUSE;
  const [x, y, z] = piece.at;
  const hop = piece.hopM * 4 * share * (1 - share);
  const thin = Math.min(...piece.size);
  const lies = thin === piece.size[1] ? 0 : Math.PI / 2;
  const fallsSideways = thin === piece.size[0];
  return {
    at: [
      x + windX * along - windZ * aside,
      lerp(y, LAID_M, share) + hop,
      z + windZ * along + windX * aside,
    ],
    tilt: [
      lerp(piece.tilt[0], fallsSideways ? 0 : lies, share),
      piece.tilt[1] + spin(share, piece.turns),
      lerp(piece.tilt[2], fallsSideways ? lies : 0, share),
    ],
    share,
  };
}

export function roofStands(gustKmh: number): boolean {
  return gustKmh < FATES.truss.fails[0];
}

export function farWallStands(gustKmh: number): boolean {
  return gustKmh < FATES.gable.fails[0];
}

export function roomStandsAlone(gustKmh: number): boolean {
  return gustKmh >= FATES.innerWall.fails[1] && gustKmh < FATES.roomWall.fails[0];
}
