import { BufferAttribute, BufferGeometry, Color, TorusGeometry } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { Point } from '../../ids';
import { block, joined, painted, pipe, rod } from './build';

const AXES = 3;
const STERN = -2;
const BOW = 9.55;
const HALF_BEAM = 1.98;
const WIDEST = 0.42;

const TONES = {
  hull: '#1d3f70',
  antifoul: '#7d2f2a',
  stripe: '#eef1f2',
  deck: '#efe7d6',
  teak: '#a3764c',
  cabin: '#f3eee2',
  glass: '#141b26',
  steel: '#dfe5ea',
  spar: '#e7ebee',
  sail: '#fff3df',
  wire: '#c9d2da',
  black: '#15181d',
  wheel: '#3a2c20',
} as const;

const COCKPIT = { from: -1.55, to: 2.25, half: 0.92, seats: 0.2, sole: 0.62, well: 0.49 } as const;
const COAMING = { from: -1.67, to: 2.29, half: 1.05, rise: 0.12 } as const;
const TOE_RAIL = 0.14;
const MAST = { x: 5.05, foot: 1.35, top: 15.1 } as const;
const BOOM = { y: 2.75, length: 3.35, swing: 0.4 } as const;

type Tint = (x: number, y: number, z: number) => string;

function halfBeam(share: number): number {
  if (share < WIDEST) return HALF_BEAM - 0.3 * ((WIDEST - share) / WIDEST) ** 2;
  return HALF_BEAM * (1 - 0.985 * ((share - WIDEST) / (1 - WIDEST)) ** 2.15);
}

function sheer(share: number): number {
  return 1.12 + 0.44 * share ** 2.2 + 0.05 * (1 - share) ** 2;
}

function draught(share: number): number {
  return -0.6 * Math.sin(Math.PI * Math.min(1, share * 0.93 + 0.05)) ** 0.8;
}

function grid(
  rows: number,
  columns: number,
  spot: (row: number, column: number) => Point,
  tint: Tint,
) {
  const positions = new Float32Array((rows + 1) * (columns + 1) * AXES);
  const colors = new Float32Array(positions.length);
  const faces: number[] = [];
  const tone = new Color();
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const at = row * (columns + 1) + column;
      const point = spot(row, column);
      positions.set(point, at * AXES);
      tone.set(tint(...point)).toArray(colors, at * AXES);
      if (row === rows || column === columns) continue;
      faces.push(at, at + columns + 1, at + 1, at + 1, at + columns + 1, at + columns + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setAttribute('color', new BufferAttribute(colors, AXES));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const plain = geometry.toNonIndexed();
  geometry.dispose();
  return plain;
}

function hullTint(_x: number, y: number): string {
  if (y < 0.06) return TONES.antifoul;
  if (y < 0.2) return TONES.stripe;
  return TONES.hull;
}

const HULL_LEVELS = [-1, -0.7, -0.45, -0.25, -0.1, 0.05, 0.061, 0.19, 0.201, 0.4, 0.7, 1] as const;

function hullSide(side: number): BufferGeometry {
  const stations = 34;
  return grid(
    stations,
    HULL_LEVELS.length - 1,
    (row, column) => {
      const share = row / stations;
      const [top, bottom] = [sheer(share), draught(share)];
      const level = HULL_LEVELS[column];
      const y =
        level > 0.21 ? lerp(0.2, top, (level - 0.2) / 0.8) : level < 0 ? -level * bottom : level;
      const rise = (y - bottom) / (top - bottom);
      const width = halfBeam(share) * Math.sin((Math.PI / 2) * Math.max(rise, 0) ** 0.62);
      const rake = 0.95 * share ** 8 * rise;
      return [lerp(STERN, BOW, share) + rake - 0.18 * (1 - share) ** 9 * rise, y, side * width];
    },
    hullTint,
  );
}

function transom(): BufferGeometry {
  const [top, bottom] = [sheer(0), draught(0)];
  return grid(
    8,
    10,
    (row, column) => {
      const rise = row / 8;
      const width = halfBeam(0) * Math.sin((Math.PI / 2) * rise ** 0.62);
      return [STERN - 0.18 * rise, lerp(bottom, top, rise), lerp(-width, width, column / 10)];
    },
    (_x, y) => (y < 0.2 ? hullTint(0, y) : TONES.stripe),
  );
}

const HALF_ACROSS = [0, 0.48, 0.5, 0.915, 0.925, 1.045, 1.055, 1.3, 1.55, 1.75, 2] as const;
const ACROSS = [...HALF_ACROSS.map((z) => -z).reverse(), ...HALF_ACROSS.slice(1)];
const ALONG = [
  STERN - 0.18,
  -1.9,
  -1.68,
  -1.66,
  -1.56,
  -1.54,
  -0.8,
  0,
  0.8,
  1.6,
  2.24,
  2.26,
  2.28,
  2.3,
  3,
  3.8,
  4.6,
  5.4,
  6.2,
  7,
  7.6,
  8.2,
  8.7,
  9.1,
  9.5,
  9.9,
  10.3,
  10.49,
] as const;

interface DeckBox {
  readonly from: number;
  readonly to: number;
  readonly half: number;
}

function isWithin({ from, to, half }: DeckBox, x: number, z: number): boolean {
  return x >= from && x <= to && Math.abs(z) <= half;
}

function deckShare(x: number): number {
  return Math.min(1, Math.max(0, (x - STERN) / (BOW + 0.95 - STERN)));
}

function deckRise(x: number, z: number): number {
  if (isWithin(COCKPIT, x, z)) return Math.abs(z) < COCKPIT.well ? -COCKPIT.sole : -COCKPIT.seats;
  return isWithin(COAMING, x, z) ? COAMING.rise : 0;
}

function deckPoint(row: number, column: number): Point {
  const x = ALONG[row];
  const beam = halfBeam(deckShare(x));
  const z = Math.min(beam, Math.max(-beam, ACROSS[column]));
  const camber = 0.05 * (1 - (z / Math.max(beam, 0.01)) ** 2);
  return [x, sheer(deckShare(x)) + camber + deckRise(x, z), z];
}

function isTeak(corners: readonly Point[]): boolean {
  const heights = corners.map(([, y]) => y);
  const isLevel = Math.max(...heights) - Math.min(...heights) < 0.07;
  const [x, z] = [0, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis] / 4, 0));
  const isInside = Math.abs(z) < halfBeam(deckShare(x)) - TOE_RAIL;
  const isCoaming = isWithin(COAMING, x, z) && !isWithin(COCKPIT, x, z);
  return isLevel && isInside && !isCoaming;
}

function deckFaces(teak: boolean): BufferGeometry {
  const faces: number[] = [];
  for (let row = 0; row < ALONG.length - 1; row += 1) {
    for (let column = 0; column < ACROSS.length - 1; column += 1) {
      const corners = [
        deckPoint(row, column),
        deckPoint(row + 1, column),
        deckPoint(row, column + 1),
        deckPoint(row + 1, column + 1),
      ];
      const [a, b, c, d] = corners;
      if (isTeak(corners) === teak) faces.push(...a, ...c, ...b, ...c, ...d, ...b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(faces), AXES));
  geometry.computeVertexNormals();
  return painted(geometry, teak ? TONES.teak : TONES.deck);
}

export function teakGeometry(): BufferGeometry {
  return deckFaces(true);
}

const CABIN_LEVELS: readonly (readonly [scale: number, lift: number])[] = [
  [1.02, -0.06],
  [1, 0.02],
  [0.95, 0.33],
  [0.86, 0.45],
  [0.6, 0.51],
  [0, 0.53],
];

function cabin(): BufferGeometry {
  const around = 40;
  return grid(
    around,
    CABIN_LEVELS.length - 1,
    (row, column) => {
      const angle = (-row / around) * Math.PI * 2;
      const [scale, lift] = CABIN_LEVELS[column];
      const round = (value: number) => Math.sign(value) * Math.abs(value) ** 0.45;
      const x = 4.35 + 2.15 * round(Math.cos(angle)) * lerp(1, scale, 0.6);
      const narrowing = lerp(1.08, 0.72, smoothstep(x, 2.3, 6.6));
      return [x, 1.2 + lift, round(Math.sin(angle)) * scale * narrowing];
    },
    () => TONES.cabin,
  );
}

export function hullGeometry(): BufferGeometry {
  const rubbing = [-1, 1].map((side) =>
    pipe(
      TONES.stripe,
      Array.from({ length: 13 }, (_, step): Point => {
        const share = step / 12;
        const x = lerp(STERN - 0.18 * (1 - share) ** 9, BOW + 0.95, share);
        return [x, sheer(share) + 0.02, side * halfBeam(share)];
      }),
      0.035,
      48,
      5,
    ),
  );
  return joined([hullSide(1), hullSide(-1), transom(), deckFaces(false), cabin(), ...rubbing]);
}

const WINDOWS: readonly (readonly [x: number, wide: number])[] = [
  [3.1, 0.75],
  [4.1, 0.85],
  [5.1, 0.7],
  [5.95, 0.5],
];

export function lampsGeometry(): BufferGeometry {
  const windows = [-1, 1].flatMap((side) =>
    WINDOWS.map(([x, wide]) => {
      const z = lerp(1.08, 0.72, smoothstep(x, 2.3, 6.6)) * 0.985;
      return block('#ffffff', [x, 1.4, side * z], [wide, 0.17, 0.05]);
    }),
  );
  const hatch = block('#ffffff', [2.21, 1.28, 0], [0.04, 0.62, 0.55]);
  return joined([...windows, hatch]);
}

function mainsail(): BufferGeometry {
  const [rows, columns] = [22, 10];
  const reach = MAST.top - BOOM.y - 0.35;
  return grid(
    rows,
    columns,
    (row, column) => {
      const [up, back] = [row / rows, column / columns];
      const chord = BOOM.length * (1 - up) ** 0.86 + 0.14;
      const belly = 0.42 * Math.sin(Math.PI * back ** 0.8) * (1 - up) ** 0.6 * (0.35 + up);
      const swing = BOOM.swing + 0.3 * up;
      const along = chord * back;
      return [
        MAST.x - 0.12 - along * Math.cos(swing) + belly * Math.sin(swing),
        BOOM.y + 0.16 + up * reach,
        along * Math.sin(swing) + belly * Math.cos(swing),
      ];
    },
    () => TONES.sail,
  );
}

function jib(): BufferGeometry {
  const [rows, columns] = [20, 9];
  const tack: Point = [BOW + 0.6, 1.85, 0];
  const head: Point = [MAST.x + 0.35, 13.2, 0];
  return grid(
    rows,
    columns,
    (row, column) => {
      const [up, back] = [row / rows, column / columns];
      const chord = 4.55 * (1 - up) ** 1.02 + 0.05;
      const belly = 0.6 * Math.sin(Math.PI * back ** 0.75) * (1 - up) ** 0.7 * (0.3 + up);
      const swing = 0.32 + 0.22 * up;
      const along = chord * back;
      return [
        lerp(tack[0], head[0], up) - along * Math.cos(swing) + belly * Math.sin(swing),
        lerp(tack[1], head[1], up) + along * 0.08,
        along * Math.sin(swing) + belly * Math.cos(swing),
      ];
    },
    () => TONES.sail,
  );
}

export function sailsGeometry(): BufferGeometry {
  return joined([mainsail(), jib()]);
}

export function sparsGeometry(): BufferGeometry {
  const { x, foot, top } = MAST;
  const boomEnd: Point = [
    x - BOOM.length * Math.cos(BOOM.swing) - 0.15,
    BOOM.y,
    BOOM.length * Math.sin(BOOM.swing),
  ];
  const stays = [-1, 1].flatMap((side) => [
    rod(TONES.wire, [x - 0.25, 1.35, side * 1.85], [x, 8.6, side * 0.75], 0.018, { sides: 4 }),
    rod(TONES.wire, [x, 8.6, side * 0.75], [x, top - 1.2, 0], 0.018, { sides: 4 }),
    rod(TONES.spar, [x, 8.6, 0], [x - 0.05, 8.6, side * 0.76], 0.035),
  ]);
  return joined([
    rod(TONES.spar, [x, foot, 0], [x, top, 0], 0.105, { sides: 10, tip: 0.06 }),
    rod(TONES.spar, [x, BOOM.y, 0], boomEnd, 0.075, { sides: 8 }),
    rod(TONES.wire, [BOW + 0.75, 1.62, 0], [x, top - 1, 0], 0.02, { sides: 4 }),
    ...stays,
  ]);
}

const ARCH = { half: 1.52, foot: 1.18, shoulder: 1.6, top: 1.93 } as const;

function hoop(x: number, lean: number): BufferGeometry {
  const { half, foot, shoulder, top } = ARCH;
  return pipe(
    TONES.steel,
    [
      [x - lean, foot, -half],
      [x - lean * 0.4, shoulder - 0.2, -half * 0.985],
      [x, shoulder, -half * 0.93],
      [x, top - 0.03, -half * 0.7],
      [x, top, -half * 0.35],
      [x, top, 0],
      [x, top, half * 0.35],
      [x, top - 0.03, half * 0.7],
      [x, shoulder, half * 0.93],
      [x - lean * 0.4, shoulder - 0.2, half * 0.985],
      [x - lean, foot, half],
    ],
    0.026,
    64,
    10,
  );
}

function rail(side: number): BufferGeometry[] {
  const posts = [-2.02, -1.1, 0.5, 2.1, 3.8, 5.5, 7.2, 8.8] as const;
  const footOf = (x: number): Point => {
    const share = deckShare(x);
    return [x, sheer(share) + 0.02, side * (halfBeam(share) - 0.07)];
  };
  const raised = (lift: number) =>
    posts.map((x): Point => {
      const [atX, y, z] = footOf(x);
      return [atX, y + lift, z];
    });
  const stanchions = posts.map((x, index) =>
    rod(TONES.steel, footOf(x), raised(0.64)[index], 0.014, { sides: 8 }),
  );
  return [
    ...stanchions,
    pipe(TONES.steel, raised(0.64), 0.0105, 40, 6),
    pipe(TONES.wire, raised(0.34), 0.007, 40, 5),
  ];
}

function winch(x: number, z: number): BufferGeometry[] {
  return [
    rod(TONES.steel, [x, 1.2, z], [x, 1.3, z], 0.085, { sides: 18, tip: 0.07 }),
    rod(TONES.steel, [x, 1.3, z], [x, 1.33, z], 0.09, { sides: 18 }),
  ];
}

function wheel(): BufferGeometry[] {
  const at: Point = [0.85, 1.62, 0];
  const rim = painted(
    new TorusGeometry(0.43, 0.018, 8, 40).rotateY(Math.PI / 2).translate(...at),
    TONES.wheel,
  );
  const spokes = Array.from({ length: 5 }, (_, index) => {
    const angle = (index / 5) * Math.PI * 2;
    return rod(
      TONES.steel,
      at,
      [at[0], at[1] + Math.cos(angle) * 0.43, Math.sin(angle) * 0.43],
      0.009,
    );
  });
  return [
    rim,
    ...spokes,
    block(TONES.stripe, [1.02, 1.15, 0], [0.24, 0.95, 0.3]),
    block(TONES.black, [1, 1.66, 0], [0.14, 0.12, 0.24]),
  ];
}

export function fittingsGeometry(): BufferGeometry {
  const brace = [-1, 1].flatMap((side) => [
    rod(
      TONES.steel,
      [-0.24, ARCH.shoulder, side * 1.42],
      [0.24, ARCH.shoulder, side * 1.42],
      0.018,
    ),
    rod(TONES.steel, [-0.24, ARCH.top, side * 0.32], [0.24, ARCH.top, side * 0.32], 0.02, {
      sides: 8,
    }),
  ]);
  const taffrail = [0.64, 0.34].map((lift) =>
    pipe(
      TONES.steel,
      [
        [-2.02, 1.19 + lift, -1.61],
        [-2.13, 1.19 + lift, -0.9],
        [-2.13, 1.19 + lift, 0.9],
        [-2.02, 1.19 + lift, 1.61],
      ],
      0.0125,
      24,
      6,
    ),
  );
  const cable = pipe(
    TONES.black,
    [
      [0.08, 2.34, 0.02],
      [0.11, 2.2, 0.03],
      [0.1, 2.02, 0.06],
      [0.22, 1.97, 0.3],
      [0.245, 1.9, 0.95],
      [0.235, 1.62, 1.4],
      [0.16, 1.4, 1.47],
      [0.1, 1.2, 1.5],
    ],
    0.011,
    60,
    6,
  );
  return joined([
    hoop(-0.24, 0.3),
    hoop(0.24, -0.1),
    ...brace,
    ...taffrail,
    ...rail(-1),
    ...rail(1),
    ...winch(1.7, 1.15),
    ...winch(1.7, -1.15),
    ...winch(0.2, 1.15),
    ...winch(0.2, -1.15),
    ...wheel(),
    cable,
  ]);
}

export function mountGeometry(): BufferGeometry {
  return joined([
    rod(TONES.steel, [0, ARCH.top - 0.02, 0], [0, 2.35, 0], 0.03, { sides: 12 }),
    block(TONES.steel, [0, ARCH.top + 0.012, 0], [0.56, 0.02, 0.1]),
    block(TONES.black, [0, 2.345, 0], [0.2, 0.03, 0.2]),
  ]);
}
