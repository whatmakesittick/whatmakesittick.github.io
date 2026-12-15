import { FULL_TURN } from '@core/math';
import { ENGINE_RINGS, SHIP } from '../../model/layout';
import { SHIP_SEA_LEVEL_ENGINES } from '../../model/constants';
import { MOUNT_LOOK } from '../constants';

export type PlanPoint = readonly [x: number, z: number];

const VACUUM_COUNT = 3;
const VACUUM_OFFSET = FULL_TURN / (2 * VACUUM_COUNT);

function ring(count: number, radius: number, offset = 0): PlanPoint[] {
  return Array.from({ length: count }, (_, index) => {
    const azimuth = offset + (index * FULL_TURN) / count;
    return [radius * Math.cos(azimuth), radius * Math.sin(azimuth)] as const;
  });
}

export const BOOSTER_ENGINE_POINTS: readonly PlanPoint[] = ENGINE_RINGS.flatMap(
  ({ count, radius }) => ring(count, radius),
);

export const SHIP_ENGINE_POINTS: readonly PlanPoint[] = ring(
  SHIP_SEA_LEVEL_ENGINES,
  SHIP.seaLevelRadius,
);

export const SHIP_VACUUM_POINTS: readonly PlanPoint[] = ring(
  VACUUM_COUNT,
  SHIP.vacuumRadius,
  VACUUM_OFFSET,
);

export function surfaceHeightAt(x: number, z: number): number {
  const onDeck = Math.abs(x) <= MOUNT_LOOK.deckHalf && Math.abs(z) <= MOUNT_LOOK.deckHalf;
  return onDeck ? MOUNT_LOOK.deckTop : 0;
}
