import { wrapInto } from '@core/math';
import type { PhaseId } from '../ids';
import { CYCLE_UNITS, wrapUnits } from './playback';

export const SURFACE_S = 540;
export const DESCENT_S = 540;
export const HUNT_S = 1680;
export const ASCENT_S = 480;
export const CYCLE_S = SURFACE_S + DESCENT_S + HUNT_S + ASCENT_S;

export const PHASE_SECONDS: Readonly<Record<PhaseId, { start: number; end: number }>> = {
  breathe: { start: 0, end: SURFACE_S },
  descend: { start: SURFACE_S, end: SURFACE_S + DESCENT_S },
  hunt: { start: SURFACE_S + DESCENT_S, end: SURFACE_S + DESCENT_S + HUNT_S },
  ascend: { start: SURFACE_S + DESCENT_S + HUNT_S, end: CYCLE_S },
};

export const PHASE_RANGES: Readonly<Record<PhaseId, { start: number; end: number }>> = {
  breathe: { start: 0, end: 150 },
  descend: { start: 150, end: 400 },
  hunt: { start: 400, end: 800 },
  ascend: { start: 800, end: CYCLE_UNITS },
};

const ORDER: readonly PhaseId[] = ['breathe', 'descend', 'hunt', 'ascend'];

export function phaseAt(units: number): PhaseId {
  const wrapped = wrapUnits(units);
  return ORDER.find((id) => wrapped < PHASE_RANGES[id].end) ?? 'ascend';
}

interface Segment {
  units: { start: number; end: number };
  seconds: { start: number; end: number };
}

const FLUKE_UP_SEGMENT = { seconds: 20, unitsEnd: 180 } as const;
const FIRST_BLOW_SEGMENT = { seconds: 30, unitsStart: 970 } as const;

const SEGMENTS: readonly Segment[] = ORDER.flatMap((id): Segment[] => {
  const units = PHASE_RANGES[id];
  const seconds = PHASE_SECONDS[id];
  if (id === 'descend') {
    const split = seconds.start + FLUKE_UP_SEGMENT.seconds;
    return [
      {
        units: { start: units.start, end: FLUKE_UP_SEGMENT.unitsEnd },
        seconds: { start: seconds.start, end: split },
      },
      {
        units: { start: FLUKE_UP_SEGMENT.unitsEnd, end: units.end },
        seconds: { start: split, end: seconds.end },
      },
    ];
  }
  if (id === 'ascend') {
    const split = seconds.end - FIRST_BLOW_SEGMENT.seconds;
    return [
      {
        units: { start: units.start, end: FIRST_BLOW_SEGMENT.unitsStart },
        seconds: { start: seconds.start, end: split },
      },
      {
        units: { start: FIRST_BLOW_SEGMENT.unitsStart, end: units.end },
        seconds: { start: split, end: seconds.end },
      },
    ];
  }
  return [{ units, seconds }];
});

function segmentAtUnits(units: number): Segment {
  return SEGMENTS.find((segment) => units < segment.units.end) ?? SEGMENTS[SEGMENTS.length - 1];
}

function segmentAtSeconds(seconds: number): Segment {
  return SEGMENTS.find((segment) => seconds < segment.seconds.end) ?? SEGMENTS[SEGMENTS.length - 1];
}

function secondsPerUnit({ units, seconds }: Segment): number {
  return (seconds.end - seconds.start) / (units.end - units.start);
}

export function realSeconds(units: number): number {
  const wrapped = wrapUnits(units);
  const segment = segmentAtUnits(wrapped);
  return segment.seconds.start + (wrapped - segment.units.start) * secondsPerUnit(segment);
}

export function unitsAtSeconds(seconds: number): number {
  const wrapped = wrapInto(seconds, CYCLE_S);
  const segment = segmentAtSeconds(wrapped);
  return segment.units.start + (wrapped - segment.seconds.start) / secondsPerUnit(segment);
}

export function timeLapseFactor(units: number): number {
  return secondsPerUnit(segmentAtUnits(wrapUnits(units)));
}
