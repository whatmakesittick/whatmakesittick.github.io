import { toDegrees, toRadians } from '@core/math';
import type { CityId, Inputs, RingReading, Site, VerdictId } from '../ids';
import { magneticOf } from './magnetic';
import type { MagneticPlace } from './magnetic';
import { CITIES, KM_PER_DEGREE, KP_RANGE, MIDNIGHT_DEG, NIGHT_KP, SUN_LATITUDE_DEG } from './scale';
import { elevationDeg } from './viewing';

const EDGE = { quiet: 66, perKp: 2, day: 8 } as const;
const POLEWARD = { quiet: 74, perKp: 0.6, day: 4 } as const;
const STRENGTH = { quiet: 0.25, storm: 0.75 } as const;
const LIGHT_KM = { green: 110, red: 400 } as const;
const WELL_UP_DEG = 10;

export function edgeOf(kp: number): number {
  return EDGE.quiet - EDGE.perKp * kp;
}

export function polewardOf(kp: number): number {
  return POLEWARD.quiet - POLEWARD.perKp * kp;
}

export type RingInputs = Pick<Inputs, 'kp' | 'city' | 'turned'>;

export function ringAt({ kp, city, turned }: RingInputs): RingReading {
  const strength = kp ?? NIGHT_KP;
  const midnightDeg = turned ? CITIES[city].longitude : MIDNIGHT_DEG;
  return {
    kp: strength,
    night: kp === null,
    edge: edgeOf(strength),
    poleward: polewardOf(strength),
    strength: STRENGTH.quiet + (STRENGTH.storm * strength) / KP_RANGE.max,
    midnightDeg,
    midnightTurnDeg: magneticOf({ latitude: -SUN_LATITUDE_DEG, longitude: midnightDeg }).turnDeg,
    city,
    turned,
  };
}

export function sunAt({ midnightDeg }: Pick<RingReading, 'midnightDeg'>): Site {
  return { latitude: SUN_LATITUDE_DEG, longitude: midnightDeg + 180 };
}

export type RingBounds = Pick<RingReading, 'edge' | 'poleward' | 'midnightTurnDeg'>;

export function ringPlace(ring: RingBounds, share: number, afterMidnight: number): MagneticPlace {
  const day = (1 - Math.cos(afterMidnight)) / 2;
  const [edge, poleward] = [ring.edge + EDGE.day * day, ring.poleward + POLEWARD.day * day];
  return {
    latitude: edge + (poleward - edge) * share,
    turnDeg: ring.midnightTurnDeg + toDegrees(afterMidnight),
  };
}

export function hourAngleOf(ring: RingBounds, { turnDeg }: MagneticPlace): number {
  return toRadians(turnDeg - ring.midnightTurnDeg);
}

export interface Outlook {
  readonly verdict: VerdictId;
  readonly distanceKm: number;
  readonly angleDeg: number;
}

export function outlookOf(city: CityId, kp: number | null): Outlook {
  const away = edgeOf(kp ?? NIGHT_KP) - CITIES[city].magnetic;
  const distanceKm = Math.max(0, away) * KM_PER_DEGREE;
  const angleDeg = elevationDeg(distanceKm, LIGHT_KM.green);
  const outlook = (verdict: VerdictId, angle = angleDeg) => ({
    verdict,
    distanceKm,
    angleDeg: angle,
  });
  if (distanceKm === 0) return outlook('overhead');
  if (angleDeg >= WELL_UP_DEG) return outlook('north');
  if (angleDeg >= 0) return outlook('low');
  const red = elevationDeg(distanceKm, LIGHT_KM.red);
  return red >= 0 ? outlook('red', red) : outlook('none');
}
