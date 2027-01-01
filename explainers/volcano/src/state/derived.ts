import { clamp, lerp } from '@core/math';
import { RECORD_IDS } from '../ids';
import type { AssemblyState, RecordId, VolcanoInputs } from '../ids';
import {
  DAY_RANGE,
  FORECAST_RANGE,
  LAUNCH_RANGE,
  MINUTES_PER_DAY,
  PAUSE_DAYS,
  PAUSE_START,
  RECORDS,
  assemblyStateOf,
  forecastOn,
  minutesAt,
  minutesOfDay,
  pauseDay,
  shownFountainM,
  speedOf,
  tiltAt,
} from '../model';
import type { Forecast } from '../model';

export type MomentSource = VolcanoInputs & { readonly phase: number };

const FIRST_AFTERNOON = 1;
const LEAST_FOUNTAIN_M = 5;

export function liveMinutes({ phase }: Pick<MomentSource, 'phase'>): number {
  return minutesAt(phase);
}

export function liveTilt(state: Pick<MomentSource, 'phase'>): number {
  return tiltAt(liveMinutes(state));
}

export function minutesOnDay(day: number): number {
  if (day >= FIRST_AFTERNOON) return minutesOfDay(day);
  return lerp(PAUSE_START, minutesOfDay(FIRST_AFTERNOON), day);
}

export function dayNow(minutes: number): number {
  const dawn = minutesOfDay(FIRST_AFTERNOON);
  const day =
    minutes >= dawn
      ? minutes / MINUTES_PER_DAY + PAUSE_DAYS
      : (minutes - PAUSE_START) / (dawn - PAUSE_START);
  return clamp(day, DAY_RANGE.min, DAY_RANGE.max);
}

export function sliderDay(minutes: number): number {
  return Math.max(FORECAST_RANGE.min, dayNow(minutes));
}

export function liveForecast(state: Pick<MomentSource, 'phase'>): Forecast | null {
  return forecastOn(pauseDay(liveMinutes(state)));
}

export function followsClock({
  launchMs,
  volcano,
}: Pick<VolcanoInputs, 'launchMs' | 'volcano'>): boolean {
  return launchMs === null && volcano === 'kilauea';
}

export function recordOf(launchMs: number): RecordId | null {
  return RECORD_IDS.find((id) => speedOf(RECORDS[id]) === launchMs) ?? null;
}

function toldLaunch({ launchMs }: Pick<VolcanoInputs, 'launchMs'>): number | null {
  if (launchMs === null || recordOf(launchMs) !== null) return launchMs;
  return Math.round(launchMs);
}

export function southFountainM(state: MomentSource): number {
  return shownFountainM({ launchMs: toldLaunch(state) }, 'south', liveMinutes(state));
}

export function tallestShownM(state: MomentSource): number {
  const south = southFountainM(state);
  if (state.launchMs !== null) return south;
  return Math.max(south, shownFountainM(state, 'north', liveMinutes(state)));
}

export function isFountain(heightM: number): boolean {
  return heightM >= LEAST_FOUNTAIN_M;
}

export function launchNow(state: MomentSource): number {
  return state.launchMs ?? speedOf(southFountainM(state));
}

export function toldSpeed(state: MomentSource): number {
  return toldLaunch(state) ?? launchNow(state);
}

export function launchSlider(speedMs: number): number {
  return clamp(speedMs, LAUNCH_RANGE.min, LAUNCH_RANGE.max);
}

export function createAssemblyState(state: MomentSource): AssemblyState {
  return assemblyStateOf(state, state.phase);
}
