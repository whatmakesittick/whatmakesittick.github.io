import { FULL_TURN } from '@core/math';
import type { FlightReading } from '../ids';
import {
  KMH_PER_KNOT,
  LANDING_RPM,
  LIFT_OFF_S,
  METRES_PER_SECOND_PER_KNOT,
  PROPELLER_RADIUS_M,
  SECONDS_PER_MINUTE,
  SPIN_UP_RPM,
  TOUCHDOWN_S,
  motionAt,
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
const NO_PUSH: PushSplit = { up: 0, forward: 0 };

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

export function pushSplit({ forces }: FlightReading): PushSplit {
  if (forces.propTotal <= 0) return NO_PUSH;
  return { up: forces.propUp / forces.propTotal, forward: forces.propForward / forces.propTotal };
}

export function airborneShare(phase: number): number {
  if (phase >= LIFT_OFF_S && phase <= TOUCHDOWN_S) return 1;
  const liftRpm = phase < LIFT_OFF_S ? SPIN_UP_RPM : LANDING_RPM;
  return Math.min(1, (motionAt(phase).rpm / liftRpm) ** 2);
}

export function propellersCarry({ forces }: FlightReading, phase: number): number {
  return forces.propUp * airborneShare(phase);
}

export function propellerLoads({ shares }: FlightReading, carry: number): number[] {
  return shares.map((share) => share * carry);
}

export function heaviestPropeller({ shares, rpm }: FlightReading, carry: number): PropellerLoad {
  const index = shares.reduce((best, share, i) => (share > shares[best] ? i : best), 0);
  return { index, load: shares[index] * carry, rpm: rpm[index] };
}
