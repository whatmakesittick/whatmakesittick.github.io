import type { EventId, MomentId, PhaseId, PresetId } from '../ids';
import { linearCurve } from './curve';
import type { Key } from './curve';

export const CYCLE = 100;
export const SPEED_RANGE = { min: 0.25, max: 4, step: 0.25, default: 1 } as const;
export const SNAP_CLOCK_S = 22 * 3600 + 50 * 60 + 3;

export const NODES: readonly Key[] = [
  [0, -603],
  [22, 0],
  [38, 96],
  [50, 225],
  [66, 465],
  [82, 1077],
  [CYCLE, 2997],
];

export const secondsAt = linearCurve(NODES);
export const unitAt = linearCurve(NODES.map(([unit, seconds]): Key => [seconds, unit]));

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

export const PHASES: readonly PhaseSpan[] = [
  { id: 'quiet', start: 0, end: 22 },
  { id: 'snap', start: 22, end: 38 },
  { id: 'firstLight', start: 38, end: 50 },
  { id: 'breakup', start: 50, end: 82 },
  { id: 'fading', start: 82, end: CYCLE },
];

export function phaseAt(unit: number): PhaseId {
  return (PHASES.find(({ end }) => unit < end) ?? PHASES[PHASES.length - 1]).id;
}

export const FELT_S = { p1: 25, p2: 35, p3: 144 } as const;
export const FIRST_LIGHT_S = 96;
const NEAR_SNAP_S = 182;
const BREAKUP_S = 225;
const FADING_S = 1077;

const EVENTS: readonly (readonly [id: EventId, end: number])[] = [
  ['stretch', 0],
  ['snap', FELT_S.p1],
  ['felt', FIRST_LIGHT_S],
  ['firstLight', FELT_S.p3],
  ['flow', NEAR_SNAP_S],
  ['nearSnap', BREAKUP_S],
  ['breakup', FADING_S],
];

const ROUNDING_S = 1e-6;

export function eventAt(seconds: number, south: boolean): EventId {
  if (!south) return 'calm';
  return EVENTS.find(([, end]) => seconds + ROUNDING_S < end)?.[0] ?? 'fading';
}

export const MOMENT_UNITS: Readonly<Record<MomentId, number>> = {
  snap: 22,
  firstLight: 38,
  breakup: 50,
};

export const START_UNITS: Readonly<Record<PresetId, number>> = {
  curtains: 52,
  colours: 47,
  wind: 4,
  tail: 18,
  ring: 52,
  watch: 70,
};

export const REST_UNITS: Readonly<Record<PresetId, number>> = {
  curtains: 54,
  colours: 47,
  wind: 10,
  tail: 22,
  ring: 60,
  watch: 86,
};
