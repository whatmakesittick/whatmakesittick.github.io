import { clamp, lerp } from '@core/math';
import { PHASE_IDS } from '../ids';
import type { PhaseId } from '../ids';

export const CYCLE_UNITS = 1000;

export interface PhaseRange {
  start: number;
  end: number;
}

export const PHASE_RANGES: Readonly<Record<PhaseId, PhaseRange>> = {
  press: { start: 0, end: 180 },
  wind: { start: 180, end: 300 },
  speak: { start: 300, end: 620 },
  hold: { start: 620, end: 820 },
  release: { start: 820, end: CYCLE_UNITS },
};

export const MOMENTS = {
  keyStart: 40,
  pluck: 70,
  keyBottom: 160,
  jet: 300,
  built: 620,
  held: 700,
  keyUp: 820,
  palletShut: 870,
  silent: 940,
} as const;

export const SPEAK_SECONDS = 0.8;
export const KEY_DIP_MM = 9;
export const PALLET_TRAVEL_MM = 7;

const CHANNEL_FULL = 260;
const FOOT_START = 200;
const DRAINED = 930;
const PLUCK_GRAMS = 200;
const HOLD_GRAMS = 75;
const PLUCK_DIP = 0.25;
const PAST_PLUCK_DIP = 0.4;

export function phaseAt(units: number): PhaseId {
  return PHASE_IDS.find((id) => units < PHASE_RANGES[id].end) ?? 'release';
}

function ramp(units: number, start: number, end: number): number {
  return clamp((units - start) / (end - start), 0, 1);
}

export function speakSeconds(units: number): number {
  return ramp(units, MOMENTS.jet, MOMENTS.built) * SPEAK_SECONDS;
}

export function keyDip(units: number): number {
  if (units >= MOMENTS.keyUp) return 1 - ramp(units, MOMENTS.keyUp, MOMENTS.palletShut);
  return ramp(units, MOMENTS.keyStart, MOMENTS.keyBottom);
}

export function palletOpen(units: number): number {
  return keyDip(units);
}

export function keyHeld(units: number): boolean {
  return units >= MOMENTS.keyBottom && units < MOMENTS.keyUp;
}

function windBetween(units: number, start: number, full: number): number {
  if (units >= MOMENTS.palletShut) return 1 - ramp(units, MOMENTS.palletShut, DRAINED);
  return ramp(units, start, full);
}

export function channelWind(units: number): number {
  return windBetween(units, MOMENTS.pluck, CHANNEL_FULL);
}

export function footWind(units: number): number {
  return windBetween(units, FOOT_START, MOMENTS.jet);
}

function pressingGrams(dip: number): number {
  if (dip <= PLUCK_DIP) return lerp(0, PLUCK_GRAMS, dip / PLUCK_DIP);
  const eased = ramp(dip, PLUCK_DIP, PAST_PLUCK_DIP);
  return lerp(PLUCK_GRAMS, HOLD_GRAMS, eased);
}

export function fingerGrams(units: number): number {
  if (units >= MOMENTS.keyUp) return HOLD_GRAMS * keyDip(units);
  return pressingGrams(keyDip(units));
}
