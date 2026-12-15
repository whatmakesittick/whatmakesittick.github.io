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
import { BOARD, MASS_HEIGHTS, RIDER, comHeight } from './layout';

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;
const WATTS_PER_KILOWATT = 1000;
const GROUND_EFFECT_FLOOR = PROP_RADIUS_M / 2;
const ROD_INERTIA_DIVISOR = 12;
const BOARD_GYRATION_M = 0.5;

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

export function rollInertia(riderKg: number): number {
  const centre = comHeight(riderKg);
  const [, height, width] = BOARD.battery.size;
  const rider =
    (riderKg * RIDER.stature * RIDER.stature) / ROD_INERTIA_DIVISOR +
    riderKg * (RIDER.comY - centre) ** 2;
  const battery =
    (BATTERY_KG * (height * height + width * width)) / ROD_INERTIA_DIVISOR +
    BATTERY_KG * (MASS_HEIGHTS.battery - centre) ** 2;
  const board =
    BOARD_KG * BOARD_GYRATION_M * BOARD_GYRATION_M + BOARD_KG * (MASS_HEIGHTS.board - centre) ** 2;
  return rider + battery + board;
}

export function tipSeconds(riderKg: number, shiftM: number, angleRad: number): number {
  const moment = riderKg * G * shiftM;
  return Math.sqrt((2 * angleRad * rollInertia(riderKg)) / moment);
}
