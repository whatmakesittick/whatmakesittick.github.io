import type { MotorsChoice } from '../ids';
import {
  BATTERY_KG,
  BOARD_KG,
  DISC_AREA_M2,
  ELECTRIC_SHARE,
  G,
  PROP_AREA_M2,
  PROP_RADIUS_M,
  RHO,
  STOPPED_MOTOR,
  USABLE_SHARE,
  WH_PER_KG,
} from './constants';
import { allocate } from './allocate';

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;
const WATTS_PER_KILOWATT = 1000;
const GROUND_EFFECT_FLOOR = PROP_RADIUS_M / 2;

export function idealPowerW(thrustN: number, areaM2: number): number {
  return thrustN ** 1.5 / Math.sqrt(2 * RHO * areaM2);
}

export function groundEffect(gapM: number): number {
  const ratio = PROP_RADIUS_M / (4 * Math.max(gapM, GROUND_EFFECT_FLOOR));
  return 1 / (1 - ratio * ratio);
}

export function electricPowerW(thrustsN: readonly number[], gapM = Infinity): number {
  const ideal = thrustsN.reduce(
    (sum, thrust) => sum + idealPowerW(Math.max(thrust, 0), PROP_AREA_M2),
    0,
  );
  return ideal / ELECTRIC_SHARE / groundEffect(gapM) ** 1.5;
}

export function wakeSpeed(thrustN: number, areaM2 = DISC_AREA_M2): number {
  return 2 * Math.sqrt(Math.max(thrustN, 0) / (2 * RHO * areaM2));
}

export function totalMassKg(riderKg: number, batteryKg = BATTERY_KG): number {
  return riderKg + BOARD_KG + batteryKg;
}

export function hoverThrusts(massKg: number, motors: MotorsChoice): readonly number[] {
  return allocate(massKg * G, [0, 0], motors === 'oneOut' ? STOPPED_MOTOR : null);
}

export function hoverPowerKw(massKg: number, motors: MotorsChoice): number {
  return electricPowerW(hoverThrusts(massKg, motors)) / WATTS_PER_KILOWATT;
}

export function usableWh(batteryKg: number): number {
  return batteryKg * WH_PER_KG * USABLE_SHARE;
}

export function minutesOn(wattHours: number, powerKw: number): number {
  return ((wattHours / (powerKw * WATTS_PER_KILOWATT)) * SECONDS_PER_HOUR) / SECONDS_PER_MINUTE;
}

export function hoverMinutes(massKg: number, batteryKg: number, motors: MotorsChoice): number {
  return minutesOn(usableWh(batteryKg), hoverPowerKw(massKg, motors));
}
