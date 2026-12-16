import { SITE } from '../../../model/layout';

export type GroundId = 'tile' | 'disc';
export type PaintId = GroundId | 'detail';

export interface Warp {
  half: number;
  bend: number;
}

export const WARPS: Readonly<Record<GroundId, Warp>> = {
  tile: { half: SITE.siteTile / 2, bend: 100 },
  disc: { half: SITE.groundRadius, bend: 1000 },
};

export function warpAt({ half, bend }: Warp, share: number): number {
  return bend * Math.sinh((share * 2 - 1) * Math.asinh(half / bend));
}

export function footprintAt({ half, bend }: Warp, at: number, size: number): number {
  return (Math.hypot(bend, at) * 2 * Math.asinh(half / bend)) / size;
}

const [FARM_X, , FARM_Z] = SITE.tankFarm;

export type Tank = readonly [
  x: number,
  z: number,
  radius: number,
  height: number,
  sphere: number,
  bare: number,
];

export const TANKS: readonly Tank[] = [
  ...[-30, -18, -6, 6].map((dx, index): Tank => [FARM_X + dx, FARM_Z - 14, 4.5, 30, 0, index % 2]),
  ...[-30, -22, -14, -6].map((dx): Tank => [FARM_X + dx, FARM_Z + 6, 3, 20, 0, 0]),
  [FARM_X + 18, FARM_Z - 12, 5.5, 14, 1, 0],
  [FARM_X + 32, FARM_Z - 12, 5.5, 14, 1, 0],
  [FARM_X + 25, FARM_Z + 8, 5, 13, 1, 0],
];

export const PIPE_RACK = {
  z: FARM_Z - 3,
  from: FARM_X - 38,
  to: FARM_X + 38,
  height: 3.2,
} as const;

export type Hall = readonly [x: number, z: number, width: number, depth: number, height: number];

export const HALLS: readonly Hall[] = [
  [-3060, -140, 240, 80, 32],
  [-2930, 0, 62, 48, 88],
  [-2860, 0, 62, 48, 88],
  [-2895, 40, 132, 26, 22],
  [-3150, 130, 40, 34, 81],
  [-3150, 175, 70, 50, 26],
  [-2860, 170, 90, 60, 14],
  [-3300, -10, 80, 140, 40],
  [-2780, -110, 60, 40, 12],
  [-215, -30, 34, 20, 9],
  [-212, 64, 26, 18, 7],
];

export type Ship = readonly [x: number, z: number, heading: number, length: number, wake: number];

export const SHIPS: readonly Ship[] = [
  [5600, -4200, 0.4, 140, 0],
  [8400, 3100, 1.3, 190, 1],
  [12800, -7600, -0.5, 110, 1],
  [15600, 5900, 2.1, 230, 0],
  [21000, -1800, 0.8, 150, 1],
  [3800, 9500, 0.2, 90, 1],
];

export type Area = readonly [x: number, z: number, halfX: number, halfZ: number, tone: number];

export const AREAS: readonly Area[] = [
  [-3000, 20, 440, 330, 2],
  [-3020, 0, 330, 240, 0],
  [-210, 60, 30, 22, 2],
  [FARM_X, FARM_Z, 46, 32, 2],
  [-86, -260, 26, 24, 1],
  [0, -260, 60, 60, 1],
  [-96, 0, 16, 36, 0],
  [0, 0, SITE.padHalf, SITE.padHalf, 0],
];

export const SOOT: readonly (readonly [x: number, z: number, radius: number, strength: number])[] =
  [
    [0, 0, 36, 0.85],
    [0, -260, 28, 0.55],
  ];

export const ROADS = {
  highwayZ: 112,
  bendFrom: -400,
  swing: 80,
  bendLength: 2600,
  siteX: -112,
  siteEnd: -330,
} as const;

export function highwayZ(x: number): number {
  const { highwayZ: z, bendFrom, swing, bendLength } = ROADS;
  return x < bendFrom ? z + swing * Math.sin((x - bendFrom) / bendLength) : z;
}
