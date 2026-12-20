import { FIXTURE } from '../../../model/layout';

export interface Pool {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly glow: number;
  readonly beam: number;
}

export type StationKind = 'bare' | 'rigged' | 'occupied';

export interface Station {
  readonly x: number;
  readonly z: number;
  readonly kind: StationKind;
}

export const LAMP_HEIGHT = 5.2;
export const ROOF = { bottom: 6.5, depth: 1.1, rail: 0.14, span: 12, front: 8, back: -32 } as const;
export const CEILING_HEIGHT = ROOF.bottom - ROOF.rail;

const PATH_STOPS = [-5.0, -3.15, -1.35] as const;
const PATH_POOL = { radius: 1, glow: 0.5, beam: 0.55 } as const;
const FIXTURE_POOL = { radius: 1.45, glow: 1, beam: 1 } as const;
const FIXTURE_POOL_SHIFT = -0.15;
const ROW_X = 5;
const ROW_PITCH = 3.6;
const ROW_STAGGER = 1.8;
const ROW_STATIONS = 8;
const STATION_POOL = { radius: 1.25, glow: 0.3, beam: 0 } as const;
const ROW_KINDS: Readonly<Record<number, readonly StationKind[]>> = {
  1: ['rigged', 'bare', 'rigged', 'occupied', 'rigged', 'bare', 'occupied', 'rigged'],
  [-1]: ['bare', 'rigged', 'rigged', 'bare', 'occupied', 'rigged', 'bare', 'rigged'],
};

function row(side: number): Station[] {
  const start = FIXTURE.postZ - (side > 0 ? 0 : ROW_STAGGER);
  return Array.from({ length: ROW_STATIONS }, (_, i) => ({
    x: side * ROW_X,
    z: start - i * ROW_PITCH,
    kind: ROW_KINDS[side][i],
  }));
}

export const STATIONS: readonly Station[] = [...row(1), ...row(-1)];

export const POOLS: readonly Pool[] = [
  ...PATH_STOPS.map((z) => ({ x: 0, z, ...PATH_POOL })),
  { x: 0, z: FIXTURE.postZ + FIXTURE_POOL_SHIFT, ...FIXTURE_POOL },
  ...STATIONS.map(({ x, z }) => ({ x, z, ...STATION_POOL })),
];

export const PAINTED = { minX: -7, maxX: 7, minZ: -28, maxZ: 8, pixelsPerMetre: 20 } as const;
