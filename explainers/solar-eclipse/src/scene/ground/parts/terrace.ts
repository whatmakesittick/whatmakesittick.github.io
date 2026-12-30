import { PlaneGeometry, Sphere, Vector3, Vector4 } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN, lerp, toRadians, wrapInto } from '@core/math';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import type { StraitGrid } from '../../geometry/straitData';
import { azel } from '../../stage';
import { FLOOR_M, TERRACE } from '../constants';
import { SKINS } from '../finishes';
import type { Skin } from '../finishes';
import type { Noise } from '../geometry/noise';
import { islandHeight, shoreAt } from '../geometry/relief';
import { Solids } from '../geometry/solids';
import type { Point } from '../geometry/solids';

type Bar = readonly [from: Point, to: Point, radius: number];

interface Standing {
  readonly azimuthDeg: number;
  readonly awayM: number;
  readonly turn: number;
}

const placeOf = ({ azimuthDeg, awayM }: Standing, y: number = FLOOR_M): Point => {
  const { x, z } = azel(azimuthDeg, 0).multiplyScalar(awayM);
  return [x, y, z];
};

const TRIPOD: Standing = { azimuthDeg: 85.5, awayM: 4.5, turn: 0.2 };
const CHAIRS: readonly (Standing & { readonly cloth: Skin })[] = [
  { azimuthDeg: 97.5, awayM: 4.55, turn: 0.12, cloth: SKINS.canvas },
  { azimuthDeg: 107.5, awayM: 4.75, turn: -0.2, cloth: SKINS.canvasRed },
];
const HAT: Standing = { azimuthDeg: 90.6, awayM: 6.32, turn: 0.4 };
const HEAD_M = 1.36;
const SUN_IN_THE_DARK = azel(95, 38);
const SEAT = { half: 0.25, height: 0.42, top: 0.93 } as const;

const TRIPOD_BARS: readonly Bar[] = [0.4, 0.4 + FULL_TURN / 3, 0.4 + (2 * FULL_TURN) / 3].map(
  (turn): Bar => [
    [Math.cos(turn) * 0.42, 0, Math.sin(turn) * 0.42],
    [Math.cos(turn) * 0.03, HEAD_M - 0.12, Math.sin(turn) * 0.03],
    0.014,
  ],
);

const CHAIR_BARS: readonly Bar[] = [-SEAT.half, SEAT.half].flatMap((z): Bar[] => [
  [[0.25, 0, z], [-0.21, SEAT.height, z], 0.012],
  [[-0.25, 0, z], [0.23, SEAT.height + 0.02, z], 0.012],
  [[-0.21, SEAT.height, z], [-0.35, SEAT.top, z], 0.012],
  [[-0.24, SEAT.height + 0.2, z], [0.2, SEAT.height + 0.21, z], 0.016],
  [[0.2, SEAT.height + 0.21, z], [0.23, SEAT.height + 0.02, z], 0.01],
]);

const CLOTH_BARS: readonly Bar[] = [-0.13, 0.13].flatMap((z): Bar[] => [
  [[0.2, SEAT.height, z], [-0.2, SEAT.height, z], 0.115],
  [[-0.24, SEAT.height + 0.16, z], [-0.33, SEAT.top - 0.08, z], 0.115],
]);

function chair(solids: Solids, cloth: Skin): void {
  const { half, height, top } = SEAT;
  CHAIR_BARS.forEach(([from, to, radius]) => solids.rod(from, to, radius, SKINS.frame));
  const seat = [0.22, 0.1, -0.05, -0.2].map((x, step): Point[] => {
    const sag = height + 0.02 - [0, 0.035, 0.04, 0.01][step];
    return [-1, -0.5, 0, 0.5, 1].map((side) => [x, sag - 0.02 * (1 - side * side), side * half]);
  });
  solids.loft(seat, cloth, false);
  const back = [0.14, 0.3, 0.5].map((rise): Point[] =>
    [-1, -0.5, 0, 0.5, 1].map((side) => [
      -0.21 - rise * 0.275 - 0.035 * (1 - side * side),
      Math.min(height + rise, top),
      side * half,
    ]),
  );
  solids.loft(back, cloth, false);
}

function tripod(solids: Solids): void {
  TRIPOD_BARS.forEach(([from, to, radius]) => solids.rod(from, to, radius, SKINS.black, 0.02));
  solids.rod([0, 0.72, 0], [0, HEAD_M, 0], 0.017, SKINS.black);
  solids.turned(
    [
      [0.045, HEAD_M - 0.14],
      [0.06, HEAD_M - 0.08],
      [0.04, HEAD_M - 0.02],
    ],
    8,
    SKINS.black,
  );
  const { x, y, z } = SUN_IN_THE_DARK;
  const along = (share: number): Point => [x * share, HEAD_M + 0.06 + y * share, z * share];
  const stage = (from: number, to: number, radius: number, skin: Skin) =>
    solids.rod(along(from), along(to), radius, skin, radius, 14);
  stage(-0.24, 0.22, 0.046, SKINS.hullWhite);
  stage(-0.27, -0.235, 0.05, SKINS.black);
  stage(-0.36, -0.27, 0.024, SKINS.frame);
  stage(0.18, 0.34, 0.06, SKINS.black);
  stage(0.34, 0.35, 0.064, SKINS.frame);
  const [a, b, c] = along(-0.36);
  solids.rod([a, b, c], [a - 0.03, b + 0.1, c], 0.021, SKINS.black, 0.026, 10);
  solids.rod([0, 0.55, 0], [0.05, 0.7, 0.02], 0.05, SKINS.canvas, 0.07, 6);
}

function hat(solids: Solids): void {
  solids.turned(
    [
      [0.002, 0.012],
      [0.12, 0.008],
      [0.2, 0.026],
      [0.205, 0.034],
      [0.112, 0.02],
    ],
    20,
    SKINS.straw,
  );
  solids.turned(
    [
      [0.112, 0.018],
      [0.108, 0.055],
    ],
    20,
    SKINS.ribbon,
  );
  solids.turned(
    [
      [0.108, 0.055],
      [0.096, 0.112],
      [0.06, 0.13],
      [0.001, 0.118],
    ],
    20,
    SKINS.straw,
  );
}

function walls(solids: Solids): void {
  const { east, west, north, south, wall } = TERRACE;
  const { height, thick } = wall;
  const long = north + south + 2 * thick;
  const middle = (south - north) / 2;
  const lay = (at: Point, size: Point) => {
    solids.box(at, size, SKINS.sandstone);
    const [x, y, z] = at;
    solids.box([x, y + size[1], z], [size[0] + 0.1, 0.09, size[2] + 0.1], SKINS.capstone);
  };
  lay([east + thick / 2, -1.6, middle], [thick, height + 1.51, long]);
  lay([(east - west) / 2, -1.6, -north - thick / 2], [east + west, height + 1.51, thick]);
  lay(
    [(east - west) / 2 + 2.2, -1.6, south + thick / 2],
    [east + west - 4.4, height + 1.51, thick],
  );
  lay([-west - thick / 2, -1.6, middle], [thick, height + 1.2, long]);
}

const LEAF_POINTS = 11;

function figLeaf(solids: Solids, at: Point, out: Point, size: number, roll: number): void {
  const flat = Math.hypot(out[0], out[2]) || 1;
  const side: Point = [-out[2] / flat, 0, out[0] / flat];
  const tip: Point = [out[1] * side[2], side[0] * out[2] - side[2] * out[0], -out[1] * side[0]];
  const corners = Array.from({ length: LEAF_POINTS }, (_, step): Point => {
    const turn = (FULL_TURN * step) / LEAF_POINTS + roll;
    const reach = size * (step % 2 === 0 ? 1 : 0.58);
    const [a, b] = [Math.cos(turn) * reach, Math.sin(turn) * reach];
    return [
      at[0] + side[0] * a + tip[0] * b,
      at[1] + side[1] * a + tip[1] * b,
      at[2] + side[2] * a + tip[2] * b,
    ];
  });
  solids.face([at, ...corners, corners[0]], SKINS.leaf);
}

const FIG = {
  azimuthDeg: 309,
  awayM: 8.6,
  leaves: 1300,
  crownM: 3.5,
  wide: 2.9,
  seed: 71,
} as const;

function* fig(solids: Solids): Steps<void> {
  const random = seededRandom(FIG.seed);
  solids.from(placeOf({ ...FIG, turn: 0 }, FLOOR_M - 1.4));
  solids.rod([0, 0, 0], [0.25, 1.9, 0.1], 0.2, SKINS.bark, 0.15, 8);
  for (let bough = 0; bough < 7; bough += 1) {
    const turn = (FULL_TURN * bough) / 7 + random();
    const reach = 1.1 + random() * 0.9;
    const knee: Point = [
      0.25 + Math.cos(turn) * reach * 0.5,
      2.7,
      0.1 + Math.sin(turn) * reach * 0.5,
    ];
    solids.rod([0.25, 1.85, 0.1], knee, 0.11, SKINS.bark, 0.07, 6);
    solids.rod(
      knee,
      [Math.cos(turn) * reach * 1.1, 3.3 + random() * 0.9, Math.sin(turn) * reach * 1.1],
      0.07,
      SKINS.bark,
      0.03,
      5,
    );
  }
  for (let count = 0; count < FIG.leaves; count += 1) {
    const turn = random() * FULL_TURN;
    const rise = Math.asin(1 - 1.7 * random());
    const lump = 0.72 + 0.3 * Math.sin(turn * 3 + rise * 4) * Math.cos(rise * 3);
    const reach = lump * (0.62 + 0.4 * Math.sqrt(random()));
    const out: Point = [
      Math.cos(turn) * Math.cos(rise),
      Math.sin(rise),
      Math.sin(turn) * Math.cos(rise),
    ];
    const at: Point = [
      out[0] * reach * FIG.wide,
      FIG.crownM + out[1] * reach * FIG.wide * 0.68,
      out[2] * reach * FIG.wide,
    ];
    const lean: Point = [out[0] + random() - 0.5, out[1] + 0.7 * random(), out[2] + random() - 0.5];
    const size = Math.hypot(...lean) || 1;
    figLeaf(
      solids,
      at,
      [lean[0] / size, lean[1] / size, lean[2] / size],
      0.1 + 0.07 * random(),
      random() * 3,
    );
    if (count % 200 === 0) yield;
  }
}

const AGAVES: readonly (readonly [azimuthDeg: number, awayM: number, size: number])[] = [
  [119, 9.3, 1.35],
  [127, 10.6, 1.6],
  [66, 10.4, 1.3],
  [215, 12, 1.4],
  [262, 11.5, 1.3],
];

function agave(
  solids: Solids,
  [azimuthDeg, awayM, size]: (typeof AGAVES)[number],
  seed: number,
): void {
  const random = seededRandom(seed);
  solids.from(placeOf({ azimuthDeg, awayM, turn: 0 }, FLOOR_M - 1.15));
  for (let blade = 0; blade < 26; blade += 1) {
    const turn = blade * 2.4 + random() * 0.4;
    const lift = 0.25 + (blade / 26) * 1.1 + random() * 0.12;
    const rings = [0, 0.3, 0.62, 0.88, 1].map((share, step): Point[] => {
      const bend = lift - share * share * (1.35 - lift) * 0.55;
      const away = size * share * Math.cos(bend) * 0.95 + 0.06;
      const up = size * share * Math.sin(bend);
      const half = size * [0.075, 0.085, 0.066, 0.028, 0.002][step];
      return [-1, 0, 1].map((side): Point => [
        Math.cos(turn) * away - Math.sin(turn) * side * half,
        up + (side === 0 ? -half * 0.55 : 0),
        Math.sin(turn) * away + Math.cos(turn) * side * half,
      ]);
    });
    solids.loft(rings, SKINS.agave, false);
  }
}

const SHRUBS = { count: 260, seed: 36, nearM: 27, sides: 11 } as const;

function* shrubs(solids: Solids, noise: Noise): Steps<void> {
  const random = seededRandom(SHRUBS.seed);
  solids.from([0, 0, 0]);
  for (let count = 0; count < SHRUBS.count; count += 1) {
    if (count % 60 === 0) yield;
    const degrees = random() * 360;
    const away = lerp(SHRUBS.nearM, shoreAt(degrees) * 0.74, random() ** 0.6);
    const [x, , z] = placeOf({ azimuthDeg: degrees, awayM: away, turn: 0 });
    const size = 0.3 + 0.75 * random() ** 2;
    const foot = islandHeight(x, z, noise) - 0.12;
    const rings = [1.05, 1.12, 0.92, 0.55, 0.05].map((wide, step): Point[] =>
      Array.from({ length: SHRUBS.sides }, (_, side) => {
        const turn = (FULL_TURN * side) / SHRUBS.sides;
        const reach = size * wide * (0.7 + 0.6 * random());
        const up = foot + size * [0, 0.34, 0.66, 0.9, 1][step] * (0.8 + 0.4 * random());
        return [x + Math.cos(turn) * reach, up, z + Math.sin(turn) * reach];
      }),
    );
    solids.loft(rings, random() < 0.3 ? SKINS.agave : SKINS.shrub);
  }
}

const TOWN = {
  count: 340,
  seed: 1292,
  fromDeg: 349,
  wideDeg: 33,
  nearM: 1000,
  farM: 1900,
} as const;

function town(solids: Solids, strait: StraitGrid): void {
  const random = seededRandom(TOWN.seed);
  const { azimuths, rings, heights, distanceOf } = strait;
  const distances = Array.from({ length: rings }, (_, ring) => distanceOf(ring));
  for (let count = 0; count < TOWN.count; count += 1) {
    const degrees = TOWN.fromDeg + TOWN.wideDeg * (random() + random()) * 0.5;
    const away = lerp(TOWN.nearM, TOWN.farM, random());
    const column = Math.round((wrapInto(degrees, 360) / 360) * azimuths) % azimuths;
    const ring = distances.findIndex((distance) => distance > away);
    const ground = heights[ring * azimuths + column];
    if (ground < 2) continue;
    const [x, , z] = placeOf({ azimuthDeg: degrees, awayM: distances[ring], turn: 0 });
    solids.from([x, ground - 4, z], random() * 0.5 + 0.2);
    const size: Point = [7 + 9 * random(), 8 + 5 * random(), 7 + 9 * random()];
    solids.box([0, 0, 0], size, random() < 0.85 ? SKINS.plaster : SKINS.capstone, SKINS.shade);
  }
}

export function* foreground(noise: Noise, strait: StraitGrid): Steps<BufferGeometry> {
  const solids = new Solids().from([0, FLOOR_M, 0], TERRACE.turn);
  walls(solids);
  solids.from(placeOf(HAT, FLOOR_M + TERRACE.wall.height), HAT.turn);
  hat(solids);
  solids.from(placeOf(TRIPOD), TRIPOD.turn);
  tripod(solids);
  CHAIRS.forEach((standing) => {
    solids.from(placeOf(standing), standing.turn);
    chair(solids, standing.cloth);
  });
  yield;
  AGAVES.forEach((plant, seed) => agave(solids, plant, seed + 5));
  yield;
  yield* fig(solids);
  yield* shrubs(solids, noise);
  yield;
  town(solids, strait);
  yield;
  return solids.build();
}

function placed(standing: Standing, bars: readonly Bar[]): Vector4[] {
  const [x, y, z] = placeOf(standing);
  const [cos, sin] = [Math.cos(standing.turn), Math.sin(standing.turn)];
  const at = ([a, b, c]: Point, radius: number) =>
    new Vector4(x + a * cos + c * sin, y + b, z - a * sin + c * cos, radius);
  return bars.flatMap(([from, to, radius]) => [at(from, radius), at(to, radius)]);
}

export function shadowRods(): Vector4[] {
  const { x, y, z } = SUN_IN_THE_DARK;
  const camera: Bar = [
    [-0.3 * x, HEAD_M + 0.06 - 0.3 * y, -0.3 * z],
    [0.34 * x, HEAD_M + 0.06 + 0.34 * y, 0.34 * z],
    0.052,
  ];
  return [
    ...placed(TRIPOD, [...TRIPOD_BARS, camera]),
    ...CHAIRS.flatMap((standing) => placed(standing, [...CHAIR_BARS, ...CLOTH_BARS])),
  ];
}

export function ballAround(rods: readonly Vector4[]): Vector4 {
  const ends = rods.map(({ x, y, z }) => new Vector3(x, y, z));
  const { center, radius } = new Sphere().setFromPoints(ends);
  const thickest = Math.max(...rods.map(({ w }) => w));
  return new Vector4(center.x, center.y, center.z, radius + 2 * thickest);
}

export function floorGeometry(): BufferGeometry {
  const { east, west, north, south } = TERRACE;
  const geometry = new PlaneGeometry(east + west, north + south);
  geometry.rotateX(toRadians(-90));
  geometry.translate((east - west) / 2, 0, (south - north) / 2);
  return geometry;
}
