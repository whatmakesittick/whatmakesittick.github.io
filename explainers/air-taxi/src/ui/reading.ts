import { FULL_TURN, toRadians } from '@core/math';
import type { FlightReading } from '../ids';
import {
  KMH_PER_KNOT,
  METRES_PER_SECOND_PER_KNOT,
  PROPELLER_RADIUS_M,
  SECONDS_PER_MINUTE,
} from '../model';

export interface PushSplit {
  up: number;
  forward: number;
}

export interface PropellerLoad {
  index: number;
  load: number;
  rpm: number;
}

const KMH_PER_METRE_PER_SECOND = KMH_PER_KNOT / METRES_PER_SECOND_PER_KNOT;

export function workingCount({ stopped }: FlightReading): number {
  return stopped.filter((isStopped) => !isStopped).length;
}

export function hasStopped(reading: FlightReading): boolean {
  return workingCount(reading) < reading.stopped.length;
}

export function workingRpm(reading: FlightReading): number {
  const working = reading.rpm.filter((_, index) => !reading.stopped[index]);
  if (working.length === 0) return 0;
  return working.reduce((sum, rpm) => sum + rpm, 0) / working.length;
}

export function tipSpeedKmh(rpm: number): number {
  const metresPerSecond = (FULL_TURN * PROPELLER_RADIUS_M * rpm) / SECONDS_PER_MINUTE;
  return metresPerSecond * KMH_PER_METRE_PER_SECOND;
}

export function pushSplit({ tiltEffective }: FlightReading): PushSplit {
  const angle = toRadians(tiltEffective);
  return { up: Math.sin(angle), forward: Math.cos(angle) };
}

export function propellerLoads({ shares }: FlightReading, carry: number): number[] {
  return shares.map((share) => share * carry);
}

export function heaviestPropeller({ shares, rpm }: FlightReading, carry: number): PropellerLoad {
  const index = shares.reduce((best, share, i) => (share > shares[best] ? i : best), 0);
  return { index, load: shares[index] * carry, rpm: rpm[index] };
}
