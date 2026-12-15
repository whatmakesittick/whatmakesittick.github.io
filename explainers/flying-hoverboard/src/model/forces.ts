import type { FlightReading } from '../ids';
import { DRAG_AREA_M2, G, RHO } from './constants';
import { totalMassKg } from './hover';

export const WEIGHT_ARROW_M = 1.2;
export const MOTOR_ARROW_GAIN = 2;
export const SIDEWAYS_ARROW_GAIN = 10;

export interface ForceReading {
  weight: number;
  thrust: number;
  drag: number;
  sideways: number;
  motors: readonly number[];
}

export function dragN(speed: number): number {
  return 0.5 * RHO * DRAG_AREA_M2 * speed * speed;
}

export function forcesAt(flight: FlightReading, riderKg: number): ForceReading {
  const weight = totalMassKg(riderKg) * G;
  return {
    weight: 1,
    thrust: flight.thrustN / weight,
    drag: dragN(flight.speed) / weight,
    sideways: (flight.thrustN * Math.sin(flight.tilt)) / weight,
    motors: flight.motorThrustsN.map((value) => value / weight),
  };
}

export function motorArrowScale(thrustN: number, meanN: number): number {
  if (meanN <= 0 || thrustN <= 0) return 0;
  return 1 + MOTOR_ARROW_GAIN * (thrustN / meanN - 1);
}

export function workingMean(flight: FlightReading): number {
  const working = flight.motorThrustsN.filter((_, index) => index !== flight.stopped);
  return working.reduce((sum, value) => sum + value, 0) / working.length;
}
