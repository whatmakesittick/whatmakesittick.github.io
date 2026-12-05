import { FULL_TURN, clamp, smoothstep, wrapInto } from '@core/math';
import type { AssemblyState, BlowReading } from '../../../ids';
import { CHASES, squidBearing } from '../../../model/chases';
import type { ChaseSchedule } from '../../../model/chases';
import { CYCLE_UNITS, SPEED_RANGE, unitsPerSecond, wrapUnits } from '../../../model/playback';
import { headingAt, speedAt } from '../../../model/profile';
import { CYCLE_S, PHASE_SECONDS, realSeconds } from '../../../model/timeMap';
import { CALF_LOOK, FLIPPER, FLUKE_UP, JAW, SURFACE_REST, TURN } from '../../constants';
import type { RestingMember } from '../../constants';
import type { StrokeInputs } from '../../pose';
import type { WhaleBodyPose } from '../contracts';

export interface Gulp {
  readonly index: number;
  readonly ageS: number;
}

export interface RestingPose {
  readonly body: WhaleBodyPose;
  readonly heaveM: number;
  readonly pitchRad: number;
  readonly rollRad: number;
  readonly yawRad: number;
}

export interface GroupBlowSchedule {
  readonly periodUnits: number;
  readonly offsetUnits: number;
  readonly lengthUnits: number;
}

const DESCENT_START_S = PHASE_SECONDS.descend.start;
const GULP_S = JAW.holdS + JAW.closeS;
const DISPLAY_UNITS_PER_S = unitsPerSecond(SPEED_RANGE.default);
const PITCH_LAG_RAD = Math.PI / 3;
const ROLL_LAG_RAD = 2;

function sinceDescent(seconds: number): number {
  return seconds - DESCENT_START_S;
}

function bump(value: number, [riseFrom, riseTo, fallFrom, fallTo]: readonly number[]): number {
  return smoothstep(value, riseFrom, riseTo) * (1 - smoothstep(value, fallFrom, fallTo));
}

export function archAt(seconds: number): number {
  const tau = sinceDescent(seconds);
  const [riseFrom, riseTo] = FLUKE_UP.archRiseS;
  const [fallFrom, fallTo] = FLUKE_UP.archFallS;
  return bump(tau, [riseFrom, riseTo, fallFrom, fallTo]);
}

export function restAt(seconds: number): number {
  const [leaveFrom, leaveTo] = SURFACE_REST.leaveS;
  const leaving = 1 - smoothstep(sinceDescent(seconds), leaveFrom, leaveTo);
  const arriving = smoothstep(seconds, CYCLE_S - SURFACE_REST.arriveBeforeEndS, CYCLE_S);
  return Math.max(leaving, arriving);
}

export function lastCapture(seconds: number): ChaseSchedule | null {
  let found: ChaseSchedule | null = null;
  for (const chase of CHASES) if (chase.captureS <= seconds) found = chase;
  return found;
}

export function restingGulp(seconds: number): Gulp | null {
  const chase = lastCapture(seconds);
  return chase ? { index: chase.index, ageS: seconds - chase.captureS } : null;
}

export function playingGulp(previous: Gulp | null, seconds: number): Gulp | null {
  const latest = restingGulp(seconds);
  if (!latest || latest.index === previous?.index) return previous;
  return latest.ageS < GULP_S ? { index: latest.index, ageS: 0 } : latest;
}

export function advanceGulp(gulp: Gulp | null, deltaSeconds: number): Gulp | null {
  return gulp ? { index: gulp.index, ageS: gulp.ageS + deltaSeconds } : null;
}

function biteOpening(seconds: number): number {
  const chase = CHASES.find((item) => seconds >= item.buzzStartS && seconds < item.captureS);
  if (!chase) return 0;
  return smoothstep(seconds, chase.captureS - JAW.openLeadS, chase.captureS);
}

function gulpOpening(gulp: Gulp | null): number {
  if (!gulp || gulp.ageS < 0) return 0;
  return 1 - smoothstep(gulp.ageS, JAW.holdS, GULP_S);
}

export function jawAt(seconds: number, gulp: Gulp | null): number {
  return Math.max(biteOpening(seconds), gulpOpening(gulp));
}

export function brakingAt(seconds: number): number {
  const step = FLIPPER.derivativeStepS;
  const slowing =
    (speedAt(wrapInto(seconds - step, CYCLE_S)) - speedAt(wrapInto(seconds + step, CYCLE_S))) /
    (2 * step);
  return clamp(slowing / FLIPPER.brakeFullMs2, 0, 1);
}

export function flipperAt(seconds: number, rollRad: number): number {
  return Math.max(clamp(Math.abs(rollRad) / FLIPPER.rollFullRad, 0, 1), brakingAt(seconds));
}

export function headingRateAt(units: number): number {
  const step = TURN.derivativeStepUnits;
  const ahead = headingAt(realSeconds(units + step));
  const behind = headingAt(realSeconds(units - step));
  return ((ahead - behind) / (2 * step)) * DISPLAY_UNITS_PER_S;
}

function homing(state: AssemblyState): number {
  const { chase } = state;
  if (!chase || chase.stage === 'recover') return 0;
  return TURN.homing * chase.presence * clamp(chase.azimuthRad / TURN.homingFullRad, -1, 1);
}

function captureJerk(gulp: Gulp | null): number {
  if (!gulp || gulp.ageS < 0 || gulp.ageS > TURN.jerkS) return 0;
  const side = Math.sign(squidBearing(gulp.index).azimuthRad);
  return side * TURN.jerk * Math.sin((Math.PI * gulp.ageS) / TURN.jerkS);
}

export function turnAt(state: AssemblyState, gulp: Gulp | null): number {
  const steering = headingRateAt(state.phase) / TURN.fullRateRadPerS;
  return clamp(steering + homing(state) + captureJerk(gulp), -1, 1);
}

export function motherBodyPose(
  state: AssemblyState,
  stroke: StrokeInputs,
  gulp: Gulp | null,
): WhaleBodyPose {
  const { seconds, rollRad } = state.dive;
  return {
    strokePhase: stroke.phase,
    strokeAmplitude: stroke.amplitude,
    arch: archAt(seconds),
    rest: restAt(seconds),
    jawOpen: jawAt(seconds, gulp),
    turn: turnAt(state, gulp),
    flipper: flipperAt(seconds, rollRad),
  };
}

export function calfLookAt(seconds: number): number {
  const leaving = bump(sinceDescent(seconds), CALF_LOOK.leaveS);
  const [beforeFrom, beforeTo] = CALF_LOOK.returnBeforeEndS;
  const [afterFrom, afterTo] = CALF_LOOK.returnAfterStartS;
  const back =
    seconds > CYCLE_S / 2
      ? smoothstep(seconds, CYCLE_S - beforeFrom, CYCLE_S - beforeTo)
      : 1 - smoothstep(seconds, afterFrom, afterTo);
  return Math.max(leaving, back);
}

export function restingPose(
  member: RestingMember,
  lifeSeconds: number,
  seconds: number,
): RestingPose {
  const idle = FULL_TURN * wrapInto(lifeSeconds / member.idlePeriodS + member.idleOffset, 1);
  const look = calfLookAt(seconds);
  return {
    body: {
      strokePhase: wrapInto(lifeSeconds / member.strokePeriodS + member.idleOffset, 1),
      strokeAmplitude: member.strokeAmplitude,
      arch: 0,
      rest: 1,
      jawOpen: 0,
      turn: member.lookTurn * look,
      flipper: 0,
    },
    heaveM: member.heaveM * Math.sin(idle),
    pitchRad: member.pitchRad * Math.sin(idle + PITCH_LAG_RAD),
    rollRad: member.rollRad * Math.sin(idle + ROLL_LAG_RAD),
    yawRad: member.lookYawRad * look,
  };
}

export function groupBlowAt(units: number, schedule: GroupBlowSchedule): BlowReading | null {
  const wrapped = wrapUnits(units - schedule.offsetUnits);
  const into = wrapped % schedule.periodUnits;
  if (into >= schedule.lengthUnits) return null;
  const index = Math.floor(wrapped / schedule.periodUnits) % (CYCLE_UNITS / schedule.periodUnits);
  return { index, progress: into / schedule.lengthUnits };
}
