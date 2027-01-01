import { clamp, smoothstep } from '@core/math';
import type { TailReading } from '../ids';
import { FELT_S, FIRST_LIGHT_S, MOMENT_UNITS } from './clock';
import { linearCurve } from './curve';
import type { Curve, Key } from './curve';
import { PROBES } from './scale';

export const SNAP_RE = 20;

const SNAP = MOMENT_UNITS.snap;
const BREAKS = SNAP - 1;
const UNITS = [0, SNAP, 24, 38, 44, 50, 56, 66, 82, 100] as const;

function over(values: readonly number[]): Curve {
  return linearCurve(UNITS.map((unit, index): Key => [unit, values[index]]));
}

const CALM_STRETCH = 0.15;
const stretch = over([CALM_STRETCH, 1, 1, 0.95, 0.85, 0.7, 0.5, 0.35, 0.2, 0.12]);
const cut = linearCurve([
  [BREAKS, 0],
  [SNAP, 0.0195],
  [24, 0.0225],
  [38, 0.035],
  [44, 0.05],
  [50, 0.06],
  [56, 0.07],
  [66, 0.05],
  [82, 0],
]);
const island = linearCurve([
  [BREAKS, 0],
  [SNAP, 0.006],
  [24, 0.012],
  [38, 0.02],
  [44, 0.025],
  [50, 0.03],
  [66, 0.03],
  [82, 0],
]);
const xLine = over([SNAP_RE, SNAP_RE, SNAP_RE, SNAP_RE, SNAP_RE, 21, 23, 26, 30, 30]);

const PLASMOID = { start: 25, perSecond: 0.089 } as const;
const PLASMOID_FADES = { start: 55, end: 75 } as const;

const jetFront = linearCurve([
  [0, SNAP_RE],
  [FELT_S.p3, -PROBES.p3[0]],
  [300, 7.5],
]);
const jetStrength = linearCurve([
  [0, 0],
  [12, 1],
  [300, 1],
  [480, 0],
]);

const CALM: TailReading = {
  stretch: CALM_STRETCH,
  cut: 0,
  island: 0,
  xLineRe: SNAP_RE,
  plasmoidRe: PLASMOID.start,
  jetRe: SNAP_RE,
  jet: 0,
  pulse: 0,
};

export function tailAt(unit: number, seconds: number, south: boolean): TailReading {
  if (!south) return CALM;
  const plasmoidRe = PLASMOID.start + PLASMOID.perSecond * Math.max(seconds, 0);
  return {
    stretch: stretch(unit),
    cut: cut(unit),
    island: island(unit) * (1 - smoothstep(plasmoidRe, PLASMOID_FADES.start, PLASMOID_FADES.end)),
    xLineRe: xLine(unit),
    plasmoidRe,
    jetRe: jetFront(seconds),
    jet: jetStrength(seconds),
    pulse: clamp(seconds / FIRST_LIGHT_S, 0, 1),
  };
}
