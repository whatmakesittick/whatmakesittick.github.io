import type { MomentId, PhaseId, PresetId, ShownMomentId } from '../ids';
import { rootOf, smoothCurve } from './tables';
import type { Knots } from './tables';

export const CYCLE = 100;
export const START_UTC_MS = Date.UTC(2009, 5, 5, 21, 30);
export const LOCAL_OFFSET_MINUTES = -360;
export const LAST_MINUTE = 66;

export type Span = readonly [from: number, to: number];

export const PHASE_SPANS: Readonly<Record<PhaseId, Span>> = {
  storm: [0, 14],
  wind: [14, 38],
  funnel: [38, 68],
  rope: [68, 92],
  after: [92, CYCLE],
};

export const SPEED_RANGE = { min: 0.25, max: 3, step: 0.25, default: 1 } as const;
export const SCRUBBER = { step: 0.1, fine: 0.5, coarse: 5 } as const;

const CLOCK_KNOTS: Knots = [
  [PHASE_SPANS.storm[0], 0],
  [PHASE_SPANS.wind[0], 22],
  [PHASE_SPANS.funnel[0], 36],
  [PHASE_SPANS.rope[0], 50],
  [PHASE_SPANS.after[0], 60],
  [CYCLE, LAST_MINUTE],
];

const CLOCK = smoothCurve(CLOCK_KNOTS);

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  hook: 18,
  beforeBirth: 20,
  birth: 22,
  windOnly: 23.5,
  lowerings: 24.717,
  hangingTip: 26.5,
  thinFunnel: 32.55,
  onGround: 35.967,
  widestTop: 39.967,
  cone: 41.433,
  strongest: 44.833,
  debris: 47,
  widestFoot: 48,
  coldAir: 51,
  rope: 59.117,
  gone: 60,
};

export function rate(speed: number): number {
  return speed;
}

export function minutesAt(unit: number): number {
  return CLOCK(unit);
}

export function unitAt(minutes: number): number {
  return rootOf(CLOCK, minutes, 0, CYCLE);
}

export function unitOf(moment: MomentId): number {
  return unitAt(MOMENTS[moment]);
}

export const END_FROM = 69;

export const REST_UNITS: Readonly<Record<PresetId, number>> = {
  storm: unitOf('cone'),
  spin: unitOf('beforeBirth'),
  funnel: unitOf('cone'),
  inside: unitOf('cone'),
  house: unitOf('debris'),
  end: END_FROM,
  radar: unitOf('hook'),
};

export const HELD_PRESETS: readonly PresetId[] = [
  'storm',
  'spin',
  'funnel',
  'inside',
  'house',
  'radar',
];

const SAME_MINUTE = 0.25;

export function shownMomentAt(unit: number): ShownMomentId | null {
  const minutes = minutesAt(unit);
  const isNow = (id: ShownMomentId) => Math.abs(MOMENTS[id] - minutes) < SAME_MINUTE;
  if (isNow('windOnly')) return 'windOnly';
  if (isNow('thinFunnel')) return 'thinFunnel';
  return isNow('cone') ? 'cone' : null;
}

export function phaseAt(unit: number): PhaseId {
  if (unit < PHASE_SPANS.wind[0]) return 'storm';
  if (unit < PHASE_SPANS.funnel[0]) return 'wind';
  if (unit < PHASE_SPANS.rope[0]) return 'funnel';
  return unit < PHASE_SPANS.after[0] ? 'rope' : 'after';
}

export function utcMsAt(minutes: number): number {
  return START_UTC_MS + minutes * 60_000;
}
