import { smoothstep } from '@core/math';
import type { OrbitReading } from '../ids';
import type { ScenePoint } from './frame';
import { horizonDip } from './layout';
import { wingAngles } from './tracking';

const DEGREES = 180 / Math.PI;
const FULL_TURN = 360;

export const ORBIT_UNITS = 20;
export const ORBIT_MINUTES = 90;
const SUN_SIDE = 36.1;
const FIRST_SUNRISE = 15;
const DEGREES_PER_UNIT = FULL_TURN / ORBIT_UNITS;
export const DAY_HALF = Math.acos(-Math.sin(horizonDip()) / Math.cos(SUN_SIDE / DEGREES)) * DEGREES;

const EDGE_UNITS = 0.6;
const DAWN_UNITS = 1.6;
const GROUND = { start: 460, perUnit: 1 } as const;
const SETTLING_UNITS = 0.4;

const SWING = { from: -54, to: -15 } as const;

function wrapDegrees(angle: number): number {
  const turned = (angle + FULL_TURN / 2) % FULL_TURN;
  return (turned < 0 ? turned + FULL_TURN : turned) - FULL_TURN / 2;
}

export function orbitAngle(phase: number): number {
  return wrapDegrees(DEGREES_PER_UNIT * (phase - FIRST_SUNRISE) - DAY_HALF);
}

export function sunDirection(angle: number): ScenePoint {
  const turn = angle / DEGREES;
  const side = SUN_SIDE / DEGREES;
  return [-Math.sin(turn) * Math.cos(side), Math.cos(turn) * Math.cos(side), -Math.sin(side)];
}

function unitsIntoDay(angle: number): number {
  return (angle + DAY_HALF) / DEGREES_PER_UNIT;
}

function unitsToSunset(angle: number): number {
  return (DAY_HALF - angle) / DEGREES_PER_UNIT;
}

function unitsToSunrise(angle: number): number {
  return (angle < 0 ? -DAY_HALF - angle : FULL_TURN - DAY_HALF - angle) / DEGREES_PER_UNIT;
}

export function isDaylight(angle: number): boolean {
  return Math.abs(angle) < DAY_HALF;
}

function unitsFromEdge(angle: number): number {
  return Math.abs(Math.abs(angle) - DAY_HALF) / DEGREES_PER_UNIT;
}

export function trackAngle(phase: number): number {
  const angle = orbitAngle(phase);
  const edge = Math.min(unitsIntoDay(angle), unitsToSunset(angle));
  const settled = smoothstep(edge, 0, SETTLING_UNITS);
  const before = -(angle + FULL_TURN / 4);
  const after = FULL_TURN / 4 - angle;
  const { from, to } = SWING;
  const swung = smoothstep(angle, from, to);
  const start = -(from + FULL_TURN / 4);
  const end = FULL_TURN / 4 - to;
  if (angle <= from) return before * settled;
  if (angle >= to) return after * settled;
  return start + (end - start) * swung;
}

export function orbitAt(phase: number): OrbitReading {
  const angle = orbitAngle(phase);
  const sun = sunDirection(angle);
  const { alpha, beta } = wingAngles(sun);
  const isDay = isDaylight(angle);
  const units = isDay ? unitsToSunset(angle) : unitsToSunrise(angle);
  return {
    angle,
    sun,
    sunlight: isDay
      ? smoothstep(Math.min(unitsIntoDay(angle), unitsToSunset(angle)), 0, EDGE_UNITS)
      : 0,
    dawn: 1 - smoothstep(unitsFromEdge(angle), 0, DAWN_UNITS),
    ground: GROUND.start + GROUND.perUnit * phase,
    isDay,
    minutesToChange: (units * ORBIT_MINUTES) / ORBIT_UNITS,
    alpha: alpha * DEGREES,
    beta: beta * DEGREES,
  };
}
