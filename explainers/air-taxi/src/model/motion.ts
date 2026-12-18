import { clamp, smoothstep } from '@core/math';
import type { PhaseId } from '../ids';
import type { Curve, Knot } from './curve';
import { cumulativeIntegral, monotoneCurve } from './curve';
import { METRES_PER_SECOND_PER_KNOT } from './scale';

export const CYCLE_SECONDS = 167;
export const LIFT_OFF_S = 6;
export const HOVER_HEIGHT_M = 3;
export const RISE_S = 4;
export const CRUISE_START_S = 74;
export const CRUISE_END_S = 90;
export const CRUISE_REAL_S = 458;
export const CRUISE_KT = 103.56;
export const TOUCHDOWN_S = 164;
export const SPIN_UP_RPM = 650;
export const HOVER_RPM = 700;
export const LANDING_RPM = 690;
export const PARKED_RPM = 120;
export const HOVER_PITCH_DEG = 21;
export const WING_PITCH_DEG = 58;
export const TABLE_STEP_S = 0.05;

export interface PhaseSpan {
  readonly id: PhaseId;
  readonly start: number;
  readonly end: number;
}

export const PHASES: readonly PhaseSpan[] = [
  { id: 'spinUp', start: 0, end: 6 },
  { id: 'hover', start: 6, end: 16 },
  { id: 'tilt', start: 16, end: 44 },
  { id: 'handover', start: 44, end: 60 },
  { id: 'wing', start: 60, end: 74 },
  { id: 'cruise', start: 74, end: 90 },
  { id: 'slowDown', start: 90, end: 102 },
  { id: 'approach', start: 102, end: 159 },
  { id: 'landing', start: 159, end: 167 },
];

interface Channels {
  readonly knots: Curve;
  readonly tilt: Curve;
  readonly rpm: Curve;
  readonly height: Curve;
  readonly pitch: Curve;
}

interface Segment {
  readonly start: number;
  readonly real: number;
  readonly channels: Channels;
}

const curve = (knots: readonly Knot[]): Curve => monotoneCurve(knots);
const constant =
  (value: number): Curve =>
  () =>
    value;
const CRUISE_HOLD_END = CRUISE_REAL_S - 70;

const SEGMENTS: readonly Segment[] = [
  {
    start: 16,
    real: 44,
    channels: {
      knots: curve([
        [0, 0],
        [11, 18],
        [22, 38],
        [29, 52],
        [34, 61],
        [36, 65],
        [38, 70],
        [42, 78],
        [44, 82],
      ]),
      tilt: curve([
        [0, 90],
        [11, 71],
        [22, 60],
        [29, 48],
        [34, 33],
        [36, 25],
        [38, 18],
        [42, 5],
        [44, 0],
      ]),
      rpm: curve([
        [0, 700],
        [11, 660],
        [22, 630],
        [29, 670],
        [34, 690],
        [38, 705],
        [44, 705],
      ]),
      height: curve([
        [0, 3],
        [11, 15],
        [22, 28],
        [29, 44],
        [34, 58],
        [36, 61],
        [38, 63],
        [42, 68],
        [44, 69],
      ]),
      pitch: curve([
        [0, 21],
        [11, 21],
        [22, 19.5],
        [29, 20.5],
        [34, 23],
        [36, 24],
        [38, 26],
        [42, 29],
        [44, 30],
      ]),
    },
  },
  {
    start: 60,
    real: 14,
    channels: {
      knots: curve([
        [0, 82],
        [2, 83],
        [14, 100],
      ]),
      tilt: constant(0),
      rpm: curve([
        [0, 705],
        [2, 690],
        [12, 300],
        [14, 290],
      ]),
      height: curve([
        [0, 69],
        [14, 110],
      ]),
      pitch: curve([
        [0, 30],
        [2, 31],
        [12, WING_PITCH_DEG],
        [14, WING_PITCH_DEG],
      ]),
    },
  },
  {
    start: CRUISE_START_S,
    real: CRUISE_REAL_S,
    channels: {
      knots: curve([
        [0, 100],
        [40, CRUISE_KT],
        [CRUISE_HOLD_END, CRUISE_KT],
        [CRUISE_REAL_S, 80],
      ]),
      tilt: constant(0),
      rpm: curve([
        [0, 290],
        [40, 280],
        [CRUISE_REAL_S - 40, 280],
        [CRUISE_REAL_S, 290],
      ]),
      height: curve([
        [0, 110],
        [70, 450],
        [CRUISE_REAL_S - 90, 450],
        [CRUISE_REAL_S, 115],
      ]),
      pitch: constant(WING_PITCH_DEG),
    },
  },
  {
    start: CRUISE_END_S,
    real: 12,
    channels: {
      knots: curve([
        [0, 80],
        [12, 60],
      ]),
      tilt: curve([
        [0, 0],
        [12, 52],
      ]),
      rpm: curve([
        [0, 290],
        [12, 720],
      ]),
      height: curve([
        [0, 115],
        [12, 95],
      ]),
      pitch: curve([
        [0, WING_PITCH_DEG],
        [12, 14],
      ]),
    },
  },
  {
    start: 102,
    real: 57,
    channels: {
      knots: curve([
        [0, 60],
        [5, 60],
        [10, 56],
        [16, 53],
        [21, 48],
        [28, 41],
        [36, 30],
        [46, 19],
        [52, 12],
        [57, 0],
      ]),
      tilt: curve([
        [0, 52],
        [10, 65],
        [16, 68],
        [21, 72],
        [28, 75],
        [36, 78],
        [46, 80],
        [52, 84],
        [57, 88],
      ]),
      rpm: curve([
        [0, 720],
        [10, 680],
        [21, 590],
        [28, 560],
        [36, 560],
        [46, 600],
        [52, 650],
        [57, 690],
      ]),
      height: curve([
        [0, 95],
        [5, 78],
        [10, 70],
        [16, 58],
        [21, 43],
        [28, 30],
        [36, 20],
        [46, 14],
        [52, 9],
        [57, 4],
      ]),
      pitch: curve([
        [0, 14],
        [10, 10],
        [21, 11],
        [28, 15],
        [36, 18],
        [46, 21],
        [57, HOVER_PITCH_DEG],
      ]),
    },
  },
];

const CRUISE_RATE_PEAK =
  1 + (CRUISE_REAL_S - (CRUISE_END_S - CRUISE_START_S)) / ((CRUISE_END_S - CRUISE_START_S) / 2);

export function cruiseShare(phase: number): number {
  return clamp((phase - CRUISE_START_S) / (CRUISE_END_S - CRUISE_START_S), 0, 1);
}

export function cruiseBump(phase: number): number {
  return Math.sin(Math.PI * cruiseShare(phase)) ** 2;
}

export function cruiseRealTime(phase: number): number {
  const length = CRUISE_END_S - CRUISE_START_S;
  const u = cruiseShare(phase);
  const bumpIntegral = length * (u / 2 - Math.sin(2 * Math.PI * u) / (4 * Math.PI));
  return length * u + (CRUISE_RATE_PEAK - 1) * bumpIntegral;
}

export function timeLapseAt(phase: number): number {
  if (phase <= CRUISE_START_S || phase >= CRUISE_END_S) return 1;
  return 1 + (CRUISE_RATE_PEAK - 1) * cruiseBump(phase);
}

export function clockAt(phase: number): number {
  if (phase <= CRUISE_START_S) return phase - LIFT_OFF_S;
  if (phase < CRUISE_END_S) return CRUISE_START_S - LIFT_OFF_S + cruiseRealTime(phase);
  return phase - LIFT_OFF_S + CRUISE_REAL_S - (CRUISE_END_S - CRUISE_START_S);
}

export function phaseAt(phase: number): PhaseId {
  const span = PHASES.find(({ end }, i) => phase < end || i === PHASES.length - 1);
  return (span ?? PHASES[PHASES.length - 1]).id;
}

interface SegmentPosition {
  readonly segment: Segment;
  readonly time: number;
  readonly index: number;
}

function segmentAt(phase: number): SegmentPosition | null {
  const index = SEGMENTS.findIndex(({ start }, i) => {
    const next = SEGMENTS[i + 1];
    const end = next ? next.start : start + SEGMENTS[i].real;
    return phase >= start && phase < end;
  });
  if (index < 0) return null;
  const segment = SEGMENTS[index];
  const time = segment.start === CRUISE_START_S ? cruiseRealTime(phase) : phase - segment.start;
  return { segment, time, index };
}

const SEGMENT_DISTANCE = SEGMENTS.map(({ channels, real }) =>
  cumulativeIntegral((t) => channels.knots(t) * METRES_PER_SECOND_PER_KNOT, real, TABLE_STEP_S),
);

const SEGMENT_OFFSET = SEGMENT_DISTANCE.reduce<number[]>(
  (offsets, table, i) => [...offsets, offsets[i] + table.total],
  [0],
);

export const TOTAL_DISTANCE_M = SEGMENT_OFFSET[SEGMENT_OFFSET.length - 1];

export function segmentDistances(): readonly number[] {
  return SEGMENT_DISTANCE.map(({ total }) => total);
}

const FIRST_MOVING_S = SEGMENTS[0].start;
const LAST_MOVING_END_S = SEGMENTS[SEGMENTS.length - 1].start + SEGMENTS[SEGMENTS.length - 1].real;

export function distanceAt(phase: number): number {
  if (phase < FIRST_MOVING_S) return 0;
  if (phase >= LAST_MOVING_END_S) return TOTAL_DISTANCE_M;
  const position = segmentAt(phase);
  if (!position) return TOTAL_DISTANCE_M;
  return SEGMENT_OFFSET[position.index] + SEGMENT_DISTANCE[position.index].at(position.time);
}

export interface MotionSample {
  readonly knots: number;
  readonly tilt: number;
  readonly rpm: number;
  readonly height: number;
  readonly pitch: number;
}

function onPad(phase: number): MotionSample {
  const spin =
    phase < LIFT_OFF_S ? (SPIN_UP_RPM * (1 - Math.cos((Math.PI * phase) / LIFT_OFF_S))) / 2 : 0;
  if (phase < LIFT_OFF_S)
    return { knots: 0, tilt: 90, rpm: spin, height: 0, pitch: HOVER_PITCH_DEG };
  const share = (phase - LIFT_OFF_S) / (FIRST_MOVING_S - LIFT_OFF_S);
  return {
    knots: 0,
    tilt: 90,
    rpm: SPIN_UP_RPM + (HOVER_RPM - SPIN_UP_RPM) * share,
    height: HOVER_HEIGHT_M * smoothstep((phase - LIFT_OFF_S) / RISE_S),
    pitch: HOVER_PITCH_DEG,
  };
}

const LANDING_DESCENT_S = TOUCHDOWN_S - LAST_MOVING_END_S;
const LANDING_TILT_S = 3;
const LANDING_START_HEIGHT_M = 4;
const LANDING_START_TILT = 88;

function landing(phase: number): MotionSample {
  const time = phase - LAST_MOVING_END_S;
  const spinDown = smoothstep(phase, TOUCHDOWN_S, CYCLE_SECONDS);
  return {
    knots: 0,
    tilt: LANDING_START_TILT + (90 - LANDING_START_TILT) * Math.min(1, time / LANDING_TILT_S),
    rpm: LANDING_RPM + (PARKED_RPM - LANDING_RPM) * spinDown,
    height: LANDING_START_HEIGHT_M * (1 - smoothstep(time / LANDING_DESCENT_S)),
    pitch: HOVER_PITCH_DEG,
  };
}

export function motionAt(phase: number): MotionSample {
  const clamped = clamp(phase, 0, CYCLE_SECONDS);
  if (clamped < FIRST_MOVING_S) return onPad(clamped);
  if (clamped >= LAST_MOVING_END_S) return landing(clamped);
  const position = segmentAt(clamped);
  if (!position) return landing(clamped);
  const { channels } = position.segment;
  const t = position.time;
  return {
    knots: channels.knots(t),
    tilt: channels.tilt(t),
    rpm: channels.rpm(t),
    height: channels.height(t),
    pitch: channels.pitch(t),
  };
}
