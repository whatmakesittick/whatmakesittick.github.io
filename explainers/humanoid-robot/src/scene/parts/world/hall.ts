import { FIXTURE } from '../../../model/layout';

export interface Pool {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly glow: number;
  readonly beam: number;
}

export interface Station {
  readonly x: number;
  readonly z: number;
  readonly stage: number;
}

export const BARE = 0;
export const RIGGED = 1;
export const OCCUPIED = 2;
const PATH_STOPS = [-5.0, -3.15, -1.35] as const;
const PATH_POOL = { radius: 1, glow: 0.5, beam: 0.55 } as const;
const FIXTURE_POOL = { radius: 1.45, glow: 1, beam: 1 } as const;
const FIXTURE_POOL_SHIFT = -0.15;
const ROW_X = 5;
const ROW_PITCH = 3.6;
const STATION_POOL = { radius: 1.25, glow: 0.3, beam: 0 } as const;
const ROWS = [
  [1, 0, [RIGGED, BARE, RIGGED, OCCUPIED, RIGGED, BARE, OCCUPIED, RIGGED]],
  [-1, 1.8, [BARE, RIGGED, RIGGED, BARE, OCCUPIED, RIGGED, BARE, RIGGED]],
] as const;

export const STATIONS: readonly Station[] = ROWS.flatMap(([side, stagger, stages]) =>
  stages.map((stage, i) => ({
    x: side * ROW_X,
    z: FIXTURE.postZ - stagger - i * ROW_PITCH,
    stage,
  })),
);

export const POOLS: readonly Pool[] = [
  ...PATH_STOPS.map((z) => ({ x: 0, z, ...PATH_POOL })),
  { x: 0, z: FIXTURE.postZ + FIXTURE_POOL_SHIFT, ...FIXTURE_POOL },
  ...STATIONS.map(({ x, z }) => ({ x, z, ...STATION_POOL })),
];

export const PAINTED = { minX: -7, maxX: 7, minZ: -28, maxZ: 8, pixelsPerMetre: 20 } as const;
