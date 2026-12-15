import { toRadians } from '@core/math';
import type { RegionSpec } from '@core/scene/regions';
import type { Point, RegionId, VehicleId } from '../ids';

export type PlanPoint = readonly [x: number, z: number];

export const TOWER = {
  centre: [-26, 0, 0] as Point,
  width: 12,
  height: 146,
  rod: 3,
  roof: 8,
  modules: 24,
  frontX: -20,
  quickDisconnectHeight: 105,
} as const;

export const CARRIAGE = { width: 14, height: 12, depth: 3 } as const;

export const ARMS = {
  hingeX: -20,
  hingeZ: 6.2,
  length: 26,
  width: 2.4,
  depth: 4,
  openAngle: toRadians(35),
  beamWidth: 1.2,
  pusherReach: 1.5,
} as const;

export const CATCH = { boosterBeamTop: 90.5, shipBeamTop: 69.5 } as const;

export const MOUNT = { deckTop: 20, ringDiameter: 10 } as const;

export const ENGINE_RINGS = [
  { count: 3, radius: 1.0 },
  { count: 10, radius: 2.55 },
  { count: 20, radius: 3.85 },
] as const;

export const BOOSTER = {
  height: 72.3,
  radius: 4.5,
  hangBase: 28,
  catchHeight: 62.5,
  finHinge: 64,
  finSpan: 4.2,
  finWidth: 5.4,
  finDepth: 0.9,
  catchBlock: { width: 1.0, inner: 4.6, outer: 5.7 },
  nozzleExitRadius: 0.6,
  bellLength: 1.6,
} as const;

export const SHIP = {
  height: 52.1,
  radius: 4.5,
  hangBase: 30,
  catchHeight: 39.5,
  forwardFlaps: { bottom: 40.5, top: 48.5, span: 4.0, stowedReach: 0.8 },
  aftFlaps: { bottom: 3, top: 14, span: 5.0, stowedReach: 1.0 },
  fitting: { width: 0.9, inner: 4.6, outer: 5.5 },
  seaLevelRadius: 1.3,
  vacuumRadius: 3.0,
  nozzleExitRadius: 0.65,
  vacuumExitRadius: 1.15,
} as const;

export const VEHICLE_CATCH_HEIGHT: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.catchHeight,
  ship: SHIP.catchHeight,
};

export const VEHICLE_HEIGHT: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.height,
  ship: SHIP.height,
};

export const SITE = {
  padHalf: 80,
  padOneTower: [-26, 0, -260] as Point,
  tankFarm: [-150, 0, -120] as Point,
  beachX: 700,
  dunes: [620, 700] as const,
  buildSiteX: -3000,
  groundRadius: 80000,
  siteTile: 3000,
} as const;

export const REGION_SPECS: Readonly<
  Record<Exclude<RegionId, 'vehicle' | 'catchPoint'>, RegionSpec>
> = {
  site: { x: [-400, 900], y: [0, 160], z: [-400, 400] },
  tower: { x: [-40, 60], y: [0, 180], z: [-32, 32] },
  catchZone: { x: [-30, 70], y: [10, 200], z: [-40, 40] },
};

export function catchPointSpec(beamTop: number): RegionSpec {
  return { x: [-5, 5], y: [beamTop - 5, beamTop + 9], z: [3, 11] };
}

export function armAngle(open: number): number {
  return open * ARMS.openAngle;
}

export function armFootprint(open: number, side: 1 | -1): readonly PlanPoint[] {
  const angle = armAngle(open);
  const along: PlanPoint = [Math.cos(angle), side * Math.sin(angle)];
  const across: PlanPoint = [-along[1], along[0]];
  const half = ARMS.width / 2;
  const hinge: PlanPoint = [ARMS.hingeX, side * ARMS.hingeZ];
  const corner = (reach: number, offset: number): PlanPoint => [
    hinge[0] + along[0] * reach + across[0] * offset,
    hinge[1] + along[1] * reach + across[1] * offset,
  ];
  return [corner(0, -half), corner(ARMS.length, -half), corner(ARMS.length, half), corner(0, half)];
}

export const BEAM_STRIP = {
  inner: ARMS.hingeZ - ARMS.width / 2,
  outer: ARMS.hingeZ - ARMS.width / 2 + ARMS.beamWidth,
} as const;
