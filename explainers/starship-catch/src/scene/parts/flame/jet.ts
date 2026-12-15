import { clamp, smoothstep } from '@core/math';
import type { AssemblyState, Point, VehicleId, VehicleReading } from '../../../ids';
import { BOOSTER, SHIP } from '../../../model/layout';
import { boosterTime, shipTime } from '../../../model/phases';
import { vehicleReading } from '../../../model/run';
import { BELL_EXIT_Y } from '../../constants';
import { BOOSTER_ENGINE_POINTS, SHIP_ENGINE_POINTS, surfaceHeightAt } from '../../geometry/engines';
import type { PlanPoint } from '../../geometry/engines';
import { vehicleAxisPoint } from '../../pose';
import { DUST, FLAME } from './constants';

export interface Jet {
  thrust: number;
  reach: number;
  length: number;
  push: number;
  bend: number;
  gap: number;
  tilt: number;
  strength: number;
  root: Point;
  hit: Point;
  onDeck: boolean;
}

const DOWNWARD = 0.3;
const SHARE_POWER = 0.5;

export const ENGINE_POINTS: Readonly<Record<VehicleId, readonly PlanPoint[]>> = {
  booster: BOOSTER_ENGINE_POINTS,
  ship: SHIP_ENGINE_POINTS,
};

export const EXIT_RADIUS: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.nozzleExitRadius,
  ship: SHIP.nozzleExitRadius,
};

export function totalThrust(throttles: readonly number[]): number {
  return throttles.reduce((sum, value) => sum + value, 0);
}

export function flameReach(thrust: number): number {
  if (thrust <= 0) return 0;
  return FLAME.lengthM * (thrust / FLAME.referenceEngines) ** FLAME.lengthPower;
}

export function readJet(vehicle: VehicleReading): Jet {
  const thrust = totalThrust(vehicle.throttles);
  const root = vehicleAxisPoint(vehicle, BELL_EXIT_Y);
  const down = Math.cos(vehicle.tilt);
  const gap = root[1] - surfaceHeightAt(root[0], root[2]);
  const along = down > DOWNWARD ? gap / down : Infinity;
  const hitX = root[0] + Math.sin(vehicle.tilt) * (Number.isFinite(along) ? along : 0);
  const hitY = surfaceHeightAt(hitX, root[2]);
  const reach = flameReach(thrust);
  const share = Math.min(1, thrust / DUST.jetEngines) ** SHARE_POWER;
  const near = Number.isFinite(along) ? clamp(1 - gap / DUST.reach, 0, 1) ** DUST.nearPower : 0;
  const [slow, fast] = FLAME.pushSpeed;
  return {
    thrust,
    reach,
    length: Math.min(reach, along + FLAME.surfaceMargin),
    push: smoothstep(vehicle.speed * down, slow, fast),
    bend: clamp((vehicle.speed * Math.sin(vehicle.tilt)) / FLAME.bendSpeed, -1, 1),
    gap,
    tilt: vehicle.tilt,
    strength: vehicle.visible ? share * near : 0,
    root,
    hit: [hitX, hitY, root[2]],
    onDeck: hitY > 0,
  };
}

export function runTime(state: AssemblyState): number {
  return state.run.vehicle.id === 'booster' ? boosterTime(state.phase) : shipTime(state.phase);
}

export function pastReadings(state: AssemblyState): VehicleReading[] {
  const { vehicle, arms } = state.run;
  const time = runTime(state);
  return Array.from({ length: DUST.lags }, (_, index) =>
    index === 0
      ? vehicle
      : vehicleReading(vehicle.id, time - index * DUST.lagStep, arms.beamTop, arms.sled),
  );
}
