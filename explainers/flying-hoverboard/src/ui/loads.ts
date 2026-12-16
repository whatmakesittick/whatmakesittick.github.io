import type { FlightReading } from '../ids';
import { toKgf } from '../model';

function workingThrustsN(flight: FlightReading): readonly number[] {
  return flight.motorThrustsN.filter((_, index) => index !== flight.stopped);
}

export function busiestShare(flight: FlightReading): number {
  return Math.max(...flight.motorShares);
}

export function spreadKgf(flight: FlightReading): number {
  const working = workingThrustsN(flight);
  return toKgf(Math.max(...working) - Math.min(...working));
}

export function shiftMetres(flight: FlightReading): number {
  const [x, z] = flight.riderShift;
  return Math.hypot(x, z);
}
