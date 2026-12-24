import { lerp, smoothstep } from '@core/math';
import type { BeatId, MomentId, PackingId, PhaseId, PresetId } from '../ids';
import { TUBE_CLEAR_AT, TUBE_EXIT_AT } from './flight';
import { longestBurn } from './packing';

export const CYCLE_UNITS = 35;

export interface Span<Id extends string> {
  readonly id: Id;
  readonly start: number;
  readonly end: number;
}

export interface Timing {
  fuse: number;
  burn: number;
}

export const LAUNCH_FROM = 6;
export const TUBE_EXIT = 10;
export const CLIMB_FROM = 12;
export const BURST_FROM = 19;
export const OPEN_FROM = 20.5;
export const CHANGE_FROM = 26;
export const FADE_FROM = 30;
export const FUSE_LIT = 7;

export const PHASES: readonly Span<PhaseId>[] = [
  { id: 'packed', start: 0, end: LAUNCH_FROM },
  { id: 'launch', start: LAUNCH_FROM, end: CLIMB_FROM },
  { id: 'climb', start: CLIMB_FROM, end: BURST_FROM },
  { id: 'burst', start: BURST_FROM, end: CHANGE_FROM },
  { id: 'change', start: CHANGE_FROM, end: FADE_FROM },
  { id: 'fade', start: FADE_FROM, end: CYCLE_UNITS },
];

export const BEATS: readonly Span<BeatId>[] = [
  { id: 'packed', start: 0, end: LAUNCH_FROM },
  { id: 'launch', start: LAUNCH_FROM, end: CLIMB_FROM },
  { id: 'climb', start: CLIMB_FROM, end: BURST_FROM },
  { id: 'crack', start: BURST_FROM, end: OPEN_FROM },
  { id: 'open', start: OPEN_FROM, end: CHANGE_FROM },
  { id: 'change', start: CHANGE_FROM, end: FADE_FROM },
  { id: 'fade', start: FADE_FROM, end: CYCLE_UNITS },
];

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  inTube: 8,
  leavesTube: TUBE_EXIT,
  climbing: CLIMB_FROM,
  caseBreaks: 18.6,
  starsLit: OPEN_FROM,
  ballOpen: 24.5,
  colourChange: 27.3,
  lastLight: 34,
};

export const MOMENT_STILLS: Readonly<Record<MomentId, number>> = {
  ...MOMENTS,
  caseBreaks: 19.3,
};

export const STILLS: Readonly<Record<PresetId, number>> = {
  box: 3,
  launch: 9,
  fuse: 15.5,
  round: MOMENTS.ballOpen,
  star: MOMENTS.colourChange,
  pattern: MOMENTS.ballOpen,
};

export const REVEAL = { from: 0.6, to: 1.6 } as const;
export const FLASH = { from: 19.15, peak: 19.6, gone: 20.6 } as const;

const CRACK_SECONDS = 0.006;
const BURN_SHARE = { opened: 0.5, changed: 0.75, end: 1.02 } as const;

type Knot = readonly [unit: number, clock: number];

function clockKnots({ fuse, burn }: Timing): readonly Knot[] {
  return [
    [LAUNCH_FROM, 0],
    [TUBE_EXIT, TUBE_EXIT_AT],
    [CLIMB_FROM, TUBE_CLEAR_AT],
    [BURST_FROM, fuse],
    [OPEN_FROM, fuse + CRACK_SECONDS],
    [CHANGE_FROM, fuse + burn * BURN_SHARE.opened],
    [FADE_FROM, fuse + burn * BURN_SHARE.changed],
    [CYCLE_UNITS, fuse + burn * BURN_SHARE.end],
  ];
}

function stretchAt(phase: number, timing: Timing): readonly [Knot, Knot] {
  const knots = clockKnots(timing);
  const next = knots.findIndex(([unit]) => unit > phase);
  const upper = next === -1 ? knots.length - 1 : Math.max(next, 1);
  return [knots[upper - 1], knots[upper]];
}

function spanAt<Id extends string>(spans: readonly Span<Id>[], phase: number): Id {
  return (spans.find(({ end }) => phase < end) ?? spans[spans.length - 1]).id;
}

export function phaseAt(phase: number): PhaseId {
  return spanAt(PHASES, phase);
}

export function beatAt(phase: number): BeatId {
  return spanAt(BEATS, phase);
}

export function timingOf({ fuse, packing }: { fuse: number; packing: PackingId }): Timing {
  return { fuse, burn: longestBurn(packing) };
}

export function clockAt(phase: number, timing: Timing): number | null {
  if (phase < LAUNCH_FROM) return null;
  const [[fromUnit, from], [toUnit, to]] = stretchAt(phase, timing);
  return lerp(from, to, Math.min((phase - fromUnit) / (toUnit - fromUnit), 1));
}

export function burstAge(phase: number, timing: Timing): number | null {
  const clock = phase < BURST_FROM ? null : clockAt(phase, timing);
  return clock === null ? null : clock - timing.fuse;
}

export function realTimeRate(phase: number, timing: Timing): number | null {
  if (phase < LAUNCH_FROM) return null;
  const [[fromUnit, from], [toUnit, to]] = stretchAt(phase, timing);
  return (to - from) / (toUnit - fromUnit);
}

export function flashAt(phase: number): number {
  return (
    smoothstep(phase, FLASH.from, FLASH.peak) * (1 - smoothstep(phase, FLASH.peak, FLASH.gone))
  );
}
