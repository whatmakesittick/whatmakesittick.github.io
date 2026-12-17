import { lerp, smoothstep } from '@core/math';
import type { MomentId, PhaseId } from '../ids';
import { PHASE_IDS } from '../ids';
import {
  ADVANCE_MM_PER_MIN,
  HEAD_RPM,
  INTO_SHAFT_MM_PER_MIN,
  LAST_SPEEDS,
  NEAR_WALL_M,
  OVERHAUL_DAYS,
  PACE_M_PER_DAY,
  RING,
  SHIELD_LENGTH_M,
} from './constants';
import { D_START } from './route';

export const CYCLE_SECONDS = 170;
export const SECONDS_PER_DAY = 86400;
const SECONDS_PER_MINUTE = 60;
const MM_PER_M = 1000;
const ANGLE_STEP_S = 0.02;
const FULL_TURN = 2 * Math.PI;
const SOLVE_STEPS = 40;

export const PHASE_RANGES: Readonly<Record<PhaseId, readonly [number, number]>> = {
  push: [0, 30],
  build: [30, 72],
  climb: [72, 96],
  lastMetres: [96, 110],
  breakthrough: [110, 146],
  intoShaft: [146, 170],
};

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  keyIn: 61,
  ringClosed: 71,
  firstDust: 113,
  bulge: 118,
  cracks: 123,
  firstFall: 127,
  groundGone: 131,
  headThrough: 137,
};

export const RIVER_SHAFT_D = 1875;
export const LAST_METRES_START_D = 20;
export const NEAR_WALL_S = 101;
export const RELEASE_STEPS_S: readonly number[] = [101.5, 103, 104.5];
export const RELEASE_RAMP_S = 0.5;
export const FACE_CHECK = {
  stop: [105, 109],
  person: [105.5, 108.5],
  restart: [109, 110],
} as const;
export const BREAK_START_D = 1.52;

const PUSH_END_D = D_START - RING.width;
const RIVER_DAYS = (PUSH_END_D - RIVER_SHAFT_D) / PACE_M_PER_DAY.river;
const LAND_DAYS = (RIVER_SHAFT_D - LAST_METRES_START_D) / PACE_M_PER_DAY.land;
export const CLIMB_DAYS = RIVER_DAYS + OVERHAUL_DAYS + LAND_DAYS;
export const CLIMB_SECONDS = CLIMB_DAYS * SECONDS_PER_DAY;

const BEFORE_CLIMB: readonly (readonly [number, number])[] = [
  [0, 0],
  [30, 3000],
  [57, 4944],
  [61, 5124],
  [71, 5134],
  [72, 5194],
];
const AFTER_CLIMB_STEPS: readonly (readonly [number, number])[] = [
  [101, 20000],
  [105, 25440],
  [109, 3600],
  [110, 300],
  [113, 1200],
  [118, 1800],
  [123, 1200],
  [127, 120],
  [131, 4],
  [137, 6],
  [146, 4800],
  [170, 27000],
];

function cumulate(start: readonly [number, number]): readonly (readonly [number, number])[] {
  let total = start[1];
  return [start, ...AFTER_CLIMB_STEPS.map(([s, step]) => [s, (total += step)] as const)];
}

const CLIMB_START_REAL = BEFORE_CLIMB[BEFORE_CLIMB.length - 1][1];
export const TIME_MAP = [...BEFORE_CLIMB, ...cumulate([96, CLIMB_START_REAL + CLIMB_SECONDS])];

const DISTANCE_MARKS: readonly (readonly [number, number])[] = [
  [96, LAST_METRES_START_D],
  [NEAR_WALL_S, NEAR_WALL_M],
  [105, BREAK_START_D],
  [110, BREAK_START_D],
  [113, 1.32],
  [118, 1.02],
  [123, 0.82],
  [127, 0.8],
  [137, 0.8],
  [146, 0],
  [170, -SHIELD_LENGTH_M],
];

const ADVANCE: readonly (readonly [end: number, mmPerMin: number | null])[] = [
  [30, ADVANCE_MM_PER_MIN],
  [72, 0],
  [96, null],
  [NEAR_WALL_S, LAST_SPEEDS.far],
  [105, LAST_SPEEDS.near],
  [110, 0],
  [127, LAST_SPEEDS.wall],
  [137, 0],
  [146, LAST_SPEEDS.wall],
  [CYCLE_SECONDS, INTO_SHAFT_MM_PER_MIN],
];

function within(s: number, [start, end]: readonly [number, number]): boolean {
  return s >= start && s < end;
}

function interpolate(samples: readonly (readonly [number, number])[], s: number): number {
  if (s <= samples[0][0]) return samples[0][1];
  for (let i = 1; i < samples.length; i += 1) {
    const [s1, v1] = samples[i];
    if (s <= s1) {
      const [s0, v0] = samples[i - 1];
      return lerp(v0, v1, (s - s0) / (s1 - s0));
    }
  }
  return samples[samples.length - 1][1];
}

export function phaseAt(s: number): PhaseId {
  return PHASE_IDS.find((id) => within(s, PHASE_RANGES[id])) ?? 'intoShaft';
}

function climbShare(s: number): number {
  return smoothstep(s, PHASE_RANGES.climb[0], PHASE_RANGES.climb[1]);
}

export function climbDaysAt(s: number): number {
  return CLIMB_DAYS * climbShare(s);
}

export function realSecondsAt(s: number): number {
  const [climbStart, climbEnd] = PHASE_RANGES.climb;
  if (s <= climbStart) return interpolate(BEFORE_CLIMB, s);
  if (s < climbEnd) return CLIMB_START_REAL + CLIMB_SECONDS * climbShare(s);
  return interpolate(TIME_MAP, s);
}

function climbDistance(days: number): number {
  if (days <= RIVER_DAYS) return PUSH_END_D - PACE_M_PER_DAY.river * days;
  if (days <= RIVER_DAYS + OVERHAUL_DAYS) return RIVER_SHAFT_D;
  return RIVER_SHAFT_D - PACE_M_PER_DAY.land * (days - RIVER_DAYS - OVERHAUL_DAYS);
}

export function distanceAt(s: number): number {
  const [pushStart, pushEnd] = PHASE_RANGES.push;
  if (s < pushEnd) return D_START - (RING.width * (s - pushStart)) / (pushEnd - pushStart);
  if (s < PHASE_RANGES.climb[0]) return PUSH_END_D;
  if (s < PHASE_RANGES.climb[1]) return climbDistance(climbDaysAt(s));
  return interpolate(DISTANCE_MARKS, s);
}

export function travelAt(s: number): number {
  return D_START - distanceAt(s);
}

function solveClimb(days: number): number {
  let low = PHASE_RANGES.climb[0];
  let high = PHASE_RANGES.climb[1];
  for (let i = 0; i < SOLVE_STEPS; i += 1) {
    const middle = (low + high) / 2;
    if (climbDaysAt(middle) < days) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export const OVERHAUL_SPAN: readonly [number, number] = [
  solveClimb(RIVER_DAYS),
  solveClimb(RIVER_DAYS + OVERHAUL_DAYS),
];

export function inOverhaul(s: number): boolean {
  return within(s, OVERHAUL_SPAN);
}

export function inFaceCheck(s: number): boolean {
  return within(s, FACE_CHECK.stop);
}

export function personInChamber(s: number): boolean {
  return within(s, FACE_CHECK.person);
}

export function advanceAt(s: number): number | null {
  const entry = ADVANCE.find(([end]) => s < end) ?? ADVANCE[ADVANCE.length - 1];
  return entry[1];
}

export function paceAt(s: number): number | null {
  if (phaseAt(s) !== 'climb') return null;
  if (inOverhaul(s)) return 0;
  return climbDaysAt(s) < RIVER_DAYS ? PACE_M_PER_DAY.river : PACE_M_PER_DAY.land;
}

function ease(s: number, start: number, end: number, from: number, to: number): number {
  return lerp(from, to, smoothstep(s, start, end));
}

export function headRpmAt(s: number): number {
  const phase = phaseAt(s);
  if (phase === 'push') return HEAD_RPM.drive;
  if (phase === 'build') return ease(s, 30, 31, HEAD_RPM.drive, 0);
  if (phase === 'climb') return inOverhaul(s) ? 0 : ease(s, 72, 73, 0, HEAD_RPM.drive);
  if (phase === 'lastMetres') {
    if (s < FACE_CHECK.stop[0]) {
      const slower = ease(s, 96, 97, HEAD_RPM.drive, HEAD_RPM.last);
      return ease(s, FACE_CHECK.stop[0] - RELEASE_RAMP_S, FACE_CHECK.stop[0], slower, 0);
    }
    return ease(s, FACE_CHECK.restart[0], FACE_CHECK.restart[1], 0, HEAD_RPM.wall);
  }
  if (phase === 'breakthrough') return HEAD_RPM.wall;
  return ease(s, 146, 150, HEAD_RPM.wall, 0);
}

const ANGLE_TABLE: readonly number[] = (() => {
  const table = [0];
  const steps = Math.ceil(CYCLE_SECONDS / ANGLE_STEP_S);
  for (let i = 1; i <= steps; i += 1) {
    const middle = (i - 0.5) * ANGLE_STEP_S;
    table.push(table[i - 1] + (headRpmAt(middle) * FULL_TURN * ANGLE_STEP_S) / SECONDS_PER_MINUTE);
  }
  return table;
})();

export function headAngleAt(s: number): number {
  const position = Math.min(Math.max(s, 0), CYCLE_SECONDS) / ANGLE_STEP_S;
  const index = Math.min(Math.floor(position), ANGLE_TABLE.length - 2);
  return lerp(ANGLE_TABLE[index], ANGLE_TABLE[index + 1], position - index);
}

export function releaseShareAt(s: number): number {
  const steps = RELEASE_STEPS_S.reduce(
    (sum, start) => sum + smoothstep(s, start - RELEASE_RAMP_S, start),
    0,
  );
  return 1 - steps / RELEASE_STEPS_S.length;
}

export function daylightAt(s: number): number {
  return smoothstep(s, PHASE_RANGES.lastMetres[0], PHASE_RANGES.lastMetres[1]);
}

export const MUD = { clean: 0.35, caked: 1 } as const;

export function mudAt(s: number): number {
  return ease(s, PHASE_RANGES.climb[0], PHASE_RANGES.climb[1], MUD.clean, MUD.caked);
}

export function ringCycleMinutes(advanceMmPerMin: number, buildMinutes: number): number {
  return (RING.width * MM_PER_M) / advanceMmPerMin + buildMinutes;
}
