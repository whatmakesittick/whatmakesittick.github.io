import { FULL_TURN } from '@core/math';
import type { VehicleId } from '../ids';
import { SHIP_SEA_LEVEL_ENGINES } from './constants';
import { ENGINE_RINGS, SHIP } from './layout';
import type { PlanPoint } from './layout';

const VACUUM_COUNT = 3;
const VACUUM_OFFSET = FULL_TURN / (2 * VACUUM_COUNT);

function ring(count: number, radius: number, offset = 0): PlanPoint[] {
  return Array.from({ length: count }, (_, index) => {
    const azimuth = offset + (index * FULL_TURN) / count;
    return [radius * Math.cos(azimuth), radius * Math.sin(azimuth)] as const;
  });
}

export const ENGINE_POINTS: Readonly<Record<VehicleId, readonly PlanPoint[]>> = {
  booster: ENGINE_RINGS.flatMap(({ count, radius }) => ring(count, radius)),
  ship: ring(SHIP_SEA_LEVEL_ENGINES, SHIP.seaLevelRadius),
};

export const SHIP_VACUUM_POINTS = ring(VACUUM_COUNT, SHIP.vacuumRadius, VACUUM_OFFSET);
