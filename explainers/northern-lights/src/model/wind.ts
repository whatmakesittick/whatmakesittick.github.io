import type { WindReading } from '../ids';
import { EARTH_KM } from './scale';

export const SUN_KM = 149.6e6;
export const WATCH_KM = 1.5e6;
export const NIGHT_KMS = 386;
export const NIGHT_PRESSURE_NPA = 1.4;
export const NOSE_RE = 10.75;
export const SHOCK_RE = 13.6;

const SECONDS_PER_DAY = 86_400;
const SECONDS_PER_MINUTE = 60;
const SQUEEZE_POWER = -1 / 6;
const FLARE_POWER = 0.6;

export function pressureNpa(kms: number): number {
  return NIGHT_PRESSURE_NPA * (kms / NIGHT_KMS) ** 2;
}

export function noseReOf(kms: number): number {
  return NOSE_RE * (pressureNpa(kms) / NIGHT_PRESSURE_NPA) ** SQUEEZE_POWER;
}

export function edgeRe(noseRe: number, fromTheSun: number): number {
  return noseRe * (2 / (1 + Math.cos(fromTheSun))) ** FLARE_POWER;
}

export interface WindFacts {
  readonly travelDays: number;
  readonly shieldKm: number;
  readonly warningMinutes: number;
}

export function windFactsOf(kms: number): WindFacts {
  return {
    travelDays: SUN_KM / kms / SECONDS_PER_DAY,
    shieldKm: noseReOf(kms) * EARTH_KM,
    warningMinutes: WATCH_KM / kms / SECONDS_PER_MINUTE,
  };
}

export function windAt(kms: number, seconds: number, south: boolean): WindReading {
  const noseRe = noseReOf(kms);
  return {
    kms,
    south,
    noseRe,
    shockRe: (noseRe * SHOCK_RE) / NOSE_RE,
    travelKm: kms * seconds,
  };
}
