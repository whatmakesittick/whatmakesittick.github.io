import { toDegrees, toRadians, wrapInto } from '@core/math';
import type { SunReading } from '../ids';
import { MINUTES_PER_DAY, START_UTC_MS } from './clock';
import { ORIGIN } from './scale';

const MS_PER_MINUTE = 60_000;
const J2000_UTC_MS = Date.UTC(2000, 0, 1, 12);
const FULL_CIRCLE = 360;

const MEAN_LONGITUDE = { start: 280.46, perDay: 0.9856474 } as const;
const MEAN_ANOMALY = { start: 357.528, perDay: 0.9856003 } as const;
const CENTRE = { once: 1.915, twice: 0.02 } as const;
const TILT_DEG = 23.4366;
const SIDEREAL = { start: 280.46062, perDay: 360.98564737 } as const;

function daysSinceJ2000(minutes: number): number {
  return (
    (START_UTC_MS - J2000_UTC_MS) / MS_PER_MINUTE / MINUTES_PER_DAY + minutes / MINUTES_PER_DAY
  );
}

function angleAt(
  { start, perDay }: Readonly<Record<'start' | 'perDay', number>>,
  days: number,
): number {
  return toRadians(wrapInto(start + perDay * days, FULL_CIRCLE));
}

export function sunAt(minutes: number): SunReading {
  const days = daysSinceJ2000(minutes);
  const anomaly = angleAt(MEAN_ANOMALY, days);
  const centre = CENTRE.once * Math.sin(anomaly) + CENTRE.twice * Math.sin(2 * anomaly);
  const longitude = angleAt(MEAN_LONGITUDE, days) + toRadians(centre);
  const tilt = toRadians(TILT_DEG);
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const hour = angleAt(SIDEREAL, days) + toRadians(ORIGIN.longitude) - ascension;
  const latitude = toRadians(ORIGIN.latitude);
  const east = -Math.cos(declination) * Math.sin(hour);
  const north =
    Math.cos(latitude) * Math.sin(declination) -
    Math.sin(latitude) * Math.cos(declination) * Math.cos(hour);
  const up =
    Math.sin(latitude) * Math.sin(declination) +
    Math.cos(latitude) * Math.cos(declination) * Math.cos(hour);
  return {
    elevationDeg: toDegrees(Math.asin(up)),
    azimuthDeg: wrapInto(toDegrees(Math.atan2(east, north)), FULL_CIRCLE),
    direction: [east, up, -north],
  };
}
