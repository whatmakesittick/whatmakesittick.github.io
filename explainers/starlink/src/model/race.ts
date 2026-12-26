import type { PlaceId, RaceId, RaceReading } from '../ids';
import { CYCLE, shareOf } from './clock';
import { EARTH_RADIUS_KM, ORBIT_HEIGHT_KM, ORBIT_RADIUS_KM, glassMs, lightMs } from './scale';

const REST_MS = 3;

export interface Race {
  readonly from: PlaceId | 'boat';
  readonly to: PlaceId;
  readonly groundKm: number;
  readonly satellites: number;
}

export const RACES: Readonly<Record<RaceId, Race>> = {
  short: { from: 'station', to: 'london', groundKm: 584, satellites: 2 },
  middle: { from: 'boat', to: 'station', groundKm: 2400, satellites: 3 },
  long: { from: 'newYork', to: 'london', groundKm: 5571, satellites: 7 },
};

export interface RaceTimes {
  readonly spaceKm: number;
  readonly glassKm: number;
  readonly spaceMs: number;
  readonly glassMs: number;
  readonly finishMs: number;
  readonly totalMs: number;
}

export function raceTimes(id: RaceId): RaceTimes {
  const { groundKm } = RACES[id];
  const spaceKm = (groundKm * ORBIT_RADIUS_KM) / EARTH_RADIUS_KM + 2 * ORBIT_HEIGHT_KM;
  const spaceMs = lightMs(spaceKm);
  const inGlassMs = glassMs(groundKm);
  const finishMs = Math.max(spaceMs, inGlassMs);
  return {
    spaceKm,
    glassKm: groundKm,
    spaceMs,
    glassMs: inGlassMs,
    finishMs,
    totalMs: finishMs + REST_MS,
  };
}

export function readRace(id: RaceId, phase: number): RaceReading {
  const times = raceTimes(id);
  const ms = shareOf({ start: 0, end: CYCLE }, phase) * times.totalMs;
  return {
    id,
    ms,
    spaceShare: Math.min(1, ms / times.spaceMs),
    glassShare: Math.min(1, ms / times.glassMs),
    spaceMs: times.spaceMs,
    glassMs: times.glassMs,
    spaceKm: times.spaceKm,
    glassKm: times.glassKm,
  };
}
