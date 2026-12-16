import { smoothstep } from '@core/math';
import type { LoadReading, VehicleId } from '../ids';
import { BLUE_WHALE_T, BOOSTER_LOAD_T, G, SETTLE_S, SHIP_LOAD_T } from './constants';
import { ORBIT, boosterTime, inOrbit, shipTime } from './phases';

const POINTS = 2;
const KG_PER_TONNE = 1000;
const NEWTONS_PER_MEGANEWTON = 1e6;
const NO_LOAD: LoadReading = { lowT: 0, highT: 0, share: 0 };

export const LOAD_RANGES: Readonly<Record<VehicleId, { low: number; high: number }>> = {
  booster: BOOSTER_LOAD_T,
  ship: SHIP_LOAD_T,
};

function hanging(vehicle: VehicleId, time: number): LoadReading {
  if (time < 0) return NO_LOAD;
  const { low, high } = LOAD_RANGES[vehicle];
  return { lowT: low, highT: high, share: smoothstep(time, 0, SETTLE_S) };
}

export function loadAt(phase: number): LoadReading {
  if (phase < ORBIT.start) return hanging('booster', boosterTime(phase));
  if (inOrbit(phase)) return NO_LOAD;
  return hanging('ship', shipTime(phase));
}

export function loadPerPointT(massT: number): number {
  return massT / POINTS;
}

export function loadPerPointMn(massT: number): number {
  return (loadPerPointT(massT) * KG_PER_TONNE * G) / NEWTONS_PER_MEGANEWTON;
}

export function whales(massT: number): number {
  return loadPerPointT(massT) / BLUE_WHALE_T;
}
