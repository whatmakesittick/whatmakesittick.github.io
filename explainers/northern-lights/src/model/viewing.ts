import { toDegrees, toRadians } from '@core/math';
import type { LookId, Site } from '../ids';
import { CHURCHILL, EARTH_KM, FLARE, FLARE_KM } from './scale';

export function elevationDeg(distanceKm: number, heightKm: number): number {
  const angle = distanceKm / EARTH_KM;
  const drop = Math.cos(angle) - EARTH_KM / (EARTH_KM + heightKm);
  return toDegrees(Math.atan2(drop, Math.sin(angle)));
}

const LOOKS: readonly (readonly [id: LookId, fromDeg: number])[] = [
  ['crown', 72],
  ['high', 45],
  ['band', 17],
  ['low', 5],
];

export interface StandFacts {
  readonly angleDeg: number;
  readonly look: LookId;
}

export function standFacts(standKm: number): StandFacts {
  const angleDeg = elevationDeg(standKm, FLARE_KM);
  return { angleDeg, look: LOOKS.find(([, from]) => angleDeg >= from)?.[0] ?? 'glow' };
}

function bearing(from: Site, to: Site): number {
  const [here, there] = [toRadians(from.latitude), toRadians(to.latitude)];
  const across = toRadians(to.longitude - from.longitude);
  return Math.atan2(
    Math.sin(across) * Math.cos(there),
    Math.cos(here) * Math.sin(there) - Math.sin(here) * Math.cos(there) * Math.cos(across),
  );
}

const SOUTH_BEARING = bearing(FLARE, CHURCHILL);

export function siteAt(standKm: number): Site {
  const [latitude, angle] = [toRadians(FLARE.latitude), standKm / EARTH_KM];
  const sine =
    Math.sin(latitude) * Math.cos(angle) +
    Math.cos(latitude) * Math.sin(angle) * Math.cos(SOUTH_BEARING);
  const across = Math.atan2(
    Math.sin(SOUTH_BEARING) * Math.sin(angle) * Math.cos(latitude),
    Math.cos(angle) - Math.sin(latitude) * sine,
  );
  return { latitude: toDegrees(Math.asin(sine)), longitude: FLARE.longitude + toDegrees(across) };
}
