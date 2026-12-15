import { clamp } from '@core/math';
import type { BatteryReading, MotorsChoice } from '../ids';
import { BATTERY_KG } from './constants';
import { CYCLE_SECONDS, clampSeconds, flightAt, stoppedAt } from './flight';
import { hoverPowerKw, minutesOn, totalMassKg, usableWh } from './hover';

export const BATTERY_TABLE_STEP_S = 0.05;

const SECONDS_PER_HOUR = 3600;
const tables = new Map<string, readonly number[]>();

function usedWhTable(riderKg: number, motors: MotorsChoice): readonly number[] {
  const key = `${riderKg}:${motors}`;
  const cached = tables.get(key);
  if (cached) return cached;
  const steps = Math.round(CYCLE_SECONDS / BATTERY_TABLE_STEP_S);
  const powers = Array.from(
    { length: steps + 1 },
    (_, index) => flightAt(index * BATTERY_TABLE_STEP_S, riderKg, motors).powerW,
  );
  const used = [0];
  for (let index = 1; index <= steps; index += 1) {
    const slice = ((powers[index - 1] + powers[index]) / 2) * BATTERY_TABLE_STEP_S;
    used.push(used[index - 1] + slice / SECONDS_PER_HOUR);
  }
  tables.set(key, used);
  return used;
}

export function usedWhAt(seconds: number, riderKg: number, motors: MotorsChoice): number {
  const table = usedWhTable(riderKg, motors);
  const position = clampSeconds(seconds) / BATTERY_TABLE_STEP_S;
  const index = Math.min(Math.floor(position), table.length - 2);
  const share = position - index;
  return table[index] + (table[index + 1] - table[index]) * share;
}

export function batteryAt(seconds: number, riderKg: number, motors: MotorsChoice): BatteryReading {
  const usable = usableWh(BATTERY_KG);
  const left = clamp(usable - usedWhAt(seconds, riderKg, motors), 0, usable);
  const running: MotorsChoice = stoppedAt(seconds, motors) === null ? 'all' : 'oneOut';
  return {
    share: left / usable,
    hoverMinutesLeft: minutesOn(left, hoverPowerKw(totalMassKg(riderKg), running)),
  };
}
