import type { EndingId, MomentId, PhaseId } from '../ids';
import { interpolateKnots, slopeAt } from './knots';
import type { Knot } from './knots';

export const CYCLE_UNITS = 36;

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

export const PHASES: readonly PhaseSpan[] = [
  { id: 'field', start: 0, end: 4 },
  { id: 'breakdown', start: 4, end: 7 },
  { id: 'twist', start: 7, end: 13 },
  { id: 'heat', start: 13, end: 19 },
  { id: 'burn', start: 19, end: 27 },
  { id: 'end', start: 27, end: CYCLE_UNITS },
];

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  firstLight: 4,
  currentStarts: 7,
  clearing: 15,
  linesWound: 16.6,
  fullPower: 19,
  slipStarts: 27,
  wallTouch: 30.5,
  heatLost: 32,
  currentLost: 34,
};

export const HEAT_GOES = 31;
export const REPLAY_END_FROM = 26;

export const CLOCK = {
  currentStarts: 0.1,
  rampHeats: 6,
  fullCurrent: 9,
  fullPower: 11,
  end: 19,
  fusionOver: 23,
  over: 31,
  heatGoes: 19.02,
  heatGone: 19.021,
  currentGone: 19.025,
  wallCool: 19.5,
} as const;

const FIELD_ON_S = -2;

const SHARED_KNOTS: readonly Knot[] = [
  [0, FIELD_ON_S],
  [4, 0],
  [7, CLOCK.currentStarts],
  [13, CLOCK.rampHeats],
  [19, CLOCK.fullPower],
  [27, CLOCK.end],
];

export const DISRUPTION_KNOTS: readonly Knot[] = [
  [HEAT_GOES, CLOCK.heatGoes],
  [MOMENTS.heatLost, CLOCK.heatGone],
  [MOMENTS.currentLost, CLOCK.currentGone],
  [CYCLE_UNITS, CLOCK.wallCool],
];

const CLOCK_KNOTS: Readonly<Record<EndingId, readonly Knot[]>> = {
  clean: [...SHARED_KNOTS, [CYCLE_UNITS, CLOCK.over]],
  disruption: [...SHARED_KNOTS, ...DISRUPTION_KNOTS],
};

export function phaseAt(phase: number): PhaseId {
  const span = PHASES.find(({ end }) => phase < end) ?? PHASES[PHASES.length - 1];
  return span.id;
}

export function shotClock(phase: number, ending: EndingId): number {
  return interpolateKnots(CLOCK_KNOTS[ending], phase);
}

export function realTimeRate(phase: number, ending: EndingId): number {
  return slopeAt(CLOCK_KNOTS[ending], phase);
}
