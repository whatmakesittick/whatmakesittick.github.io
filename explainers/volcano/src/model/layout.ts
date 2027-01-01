import type { Point, VentId } from '../ids';

export interface Body {
  readonly center: Point;
  readonly soaked: Point;
  readonly core: Point;
}

export interface Stretch {
  readonly from: Point;
  readonly to: Point;
}

export const BLOCK = { west: -35, east: 45, north: -46, south: 34, bottom: -60 } as const;

export const CUT_Z = 0;

export const VENTS: Readonly<Record<VentId, Point>> = {
  south: [0, 0, 0],
  north: [0.5, 0, -1.5],
};

export const RIM = {
  bowl: 0.36,
  floor: 0.16,
  crest: 0.64,
  high: 0.2,
  reach: 1.75,
  spouts: { south: 0.35, north: -0.9 },
} as const;

export const CRATER = { x: 13.5, z: -3.7, halfX: 13.6, halfZ: 9, floorY: -1.1 } as const;

export const PIT = { x: 11, z: -3.4, halfX: 9, halfZ: 6.5, bottomY: -5.83 } as const;

export const UEKAHUNA: Point = [4.5, 1.47, -17.5];

export const UPPER: Body = {
  center: [10, -15, -1.5],
  soaked: [7.5, 5, 7.5],
  core: [3.2, 1.7, 3],
};

export const MAIN: Body = {
  center: [16, -40, -1.5],
  soaked: [11, 10, 9],
  core: [4.8, 2.8, 4.5],
};

export const FEEDER: Stretch = { from: [15.2, -30.5, CUT_Z], to: [11.5, -19.6, CUT_Z] };

export const MANTLE_ARROW: Stretch = {
  from: [17, BLOCK.bottom, CUT_Z],
  to: [16.4, -50.5, CUT_Z],
};

export const LIFT_SOURCE: Point = [10, -15, -4];

export const COLUMN_AT: Point = [-8, 0, -2];

export const NEAR_ZONE_RADIUS = 30;
