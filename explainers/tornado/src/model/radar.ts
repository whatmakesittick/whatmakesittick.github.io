import { clamp, toRadians } from '@core/math';
import type { BeamReading, SightId } from '../ids';
import { METRES_PER_KM } from './scale';

export const RADAR_RANGE = { min: 20, max: 230, step: 5 } as const;
export const CHEYENNE_KM = 65;
export const RADAR_BEARING_DEG = 38;

const EARTH_KM = 6371;
const BENT_KM = (4 / 3) * EARTH_KM;
const BEAM_DEG = { up: 0.5, wide: 0.925 } as const;
const LEAST_M = 20;

const SIGHTS = { middleFromM: 700, highFromM: 2200 } as const;

function heightM(distanceKm: number, upDeg: number): number {
  const rise = 2 * distanceKm * BENT_KM * Math.sin(toRadians(upDeg));
  return METRES_PER_KM * (Math.sqrt(distanceKm ** 2 + BENT_KM ** 2 + rise) - BENT_KM);
}

function sightOf(centreM: number): SightId {
  if (centreM < SIGHTS.middleFromM) return 'low';
  return centreM < SIGHTS.highFromM ? 'middle' : 'high';
}

export function beamAt(distanceKm: number): BeamReading {
  const km = clamp(distanceKm, RADAR_RANGE.min, RADAR_RANGE.max);
  const centreM = heightM(km, BEAM_DEG.up);
  const half = BEAM_DEG.wide / 2;
  return {
    distanceKm: km,
    centreM,
    bottomM: Math.max(LEAST_M, heightM(km, BEAM_DEG.up - half)),
    topM: heightM(km, BEAM_DEG.up + half),
    widthM: km * METRES_PER_KM * toRadians(BEAM_DEG.wide),
    sight: sightOf(centreM),
  };
}
