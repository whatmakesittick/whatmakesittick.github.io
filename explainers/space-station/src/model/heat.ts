import type { WingReading } from '../ids';
import { interpolateKnots } from './knots';
import type { Knot } from './knots';

const STEFAN_BOLTZMANN = 5.67e-8;
const ZERO_CELSIUS = 273.15;
const WATTS_PER_KILOWATT = 1000;

const EMISSIVITY = 0.9;
const WING_AREA = 475;
export const EARTH_RETURN_KW = 40;
export const TEMPERATURE_RANGE = { min: -60, max: 10, step: 5 } as const;

const GLOW: readonly Knot[] = [
  [0, 0.2],
  [35, 0.86],
  [60, 0.95],
  [120, 1],
];
const SENT_PER_KELVIN4 = (EMISSIVITY * STEFAN_BOLTZMANN * WING_AREA) / WATTS_PER_KILOWATT;

export type WingHeat = Pick<WingReading, 'sent' | 'net'>;

export function wingHeat(celsius: number): WingHeat {
  const sent = SENT_PER_KELVIN4 * (celsius + ZERO_CELSIUS) ** 4;
  return { sent, net: sent - EARTH_RETURN_KW };
}

export function temperatureFor(net: number): number {
  return ((net + EARTH_RETURN_KW) / SENT_PER_KELVIN4) ** 0.25 - ZERO_CELSIUS;
}

export function heatGlow(net: number): number {
  return interpolateKnots(GLOW, net);
}
