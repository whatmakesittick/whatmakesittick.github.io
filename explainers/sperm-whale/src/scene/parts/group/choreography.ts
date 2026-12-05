import { FULL_TURN, clamp, smoothstep, wrapInto } from '@core/math';
import type { AssemblyState, BlowReading } from '../../../ids';
import { CHASES, buzzDistanceM, squidBearing } from '../../../model/chases';
import type { ChaseSchedule } from '../../../model/chases';
import { BLOW_DURATION_S } from '../../../model/dive';
import { CYCLE_UNITS, SPEED_RANGE, unitsPerSecond, wrapUnits } from '../../../model/playback';
import { headingAt, speedAt } from '../../../model/profile';
import { CYCLE_S, PHASE_SECONDS, realSeconds } from '../../../model/timeMap';
import { BREATH, CALF_LOOK, FLIPPER, FLUKE_UP, JAW, SURFACE_REST, TURN } from '../../constants';
import type { RestingMember } from '../../constants';
import type { StrokeInputs } from '../../pose';
import type { WhaleBodyPose } from '../contracts';

export interface Gulp {
  readonly index: number;
  readonly ageS: number;
}

export type BlowClock = Gulp;

export interface ShownMotion {
  readonly rollRad: number;
  readonly arch: number;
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
const GULP_END_S = JAW.wideS + JAW.closeS;
const WIDE_AT_S = (-JAW.openS * JAW.wideAtM) / JAW.gapeFromM;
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

function gulpAge(chase: ChaseSchedule, seconds: number): number | null {
  if (seconds >= chase.captureS) return seconds - chase.captureS;
  if (seconds < chase.buzzStartS) return null;
  const distanceM = buzzDistanceM(chase, seconds);
  return distanceM < JAW.gapeFromM ? (-JAW.openS * distanceM) / JAW.gapeFromM : null;
}

export function restingGulp(seconds: number): Gulp | null {
  let found: Gulp | null = null;
  for (const chase of CHASES) {
    const ageS = gulpAge(chase, seconds);
    if (ageS !== null) found = { index: chase.index, ageS };
  }
  return found;
}

export function gulping(gulp: Gulp | null): boolean {
  return gulp !== null && gulp.ageS >= -JAW.openS && gulp.ageS < GULP_END_S;
}

export function playingGulp(previous: Gulp | null, seconds: number): Gulp | null {
  const latest = restingGulp(seconds);
  if (!latest || latest.index === previous?.index || gulping(previous)) return previous;
  return latest.ageS < GULP_END_S ? { index: latest.index, ageS: -JAW.openS } : latest;
}

export function advanceAge(clock: Gulp | null, deltaSeconds: number): Gulp | null {
  return clock ? { index: clock.index, ageS: clock.ageS + deltaSeconds } : null;
}

export function jawAt(gulp: Gulp | null): number {
  if (!gulp) return 0;
  const opening = smoothstep(gulp.ageS, -JAW.openS, WIDE_AT_S);
  return opening * (1 - smoothstep(gulp.ageS, JAW.wideS, GULP_END_S));
}

export function heldSquidM(gulp: Gulp | null): number | null {
  if (!gulp || gulp.ageS < -JAW.openS || gulp.ageS >= JAW.wideS) return null;
  if (gulp.ageS < 0) return (-JAW.gapeFromM * gulp.ageS) / JAW.openS;
  return (-JAW.swallowM * gulp.ageS) / JAW.wideS;
}

export function restingBlow(reading: BlowReading | null): BlowClock | null {
  return reading ? { index: reading.index, ageS: reading.progress * BLOW_DURATION_S } : null;
}

export function playingBlow(
  previous: BlowClock | null,
  reading: BlowReading | null,
): BlowClock | null {
  if (previous && previous.ageS < BLOW_DURATION_S) return previous;
  if (reading && reading.index !== previous?.index) return { index: reading.index, ageS: 0 };
  return previous;
}

export function shownBlow(clock: BlowClock | null): BlowReading | null {
  if (!clock || clock.ageS >= BLOW_DURATION_S) return null;
  return { index: clock.index, progress: clock.ageS / BLOW_DURATION_S };
}

export function breathLiftAt(reading: BlowReading | null): number {
  if (!reading) return 0;
  const { progress } = reading;
  const rising = smoothstep(progress, 0, BREATH.riseTo);
  return BREATH.liftM * rising * (1 - smoothstep(progress, BREATH.fallFrom, BREATH.fallTo));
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
  const sinceClose = gulp ? gulp.ageS - JAW.wideS : -1;
  if (!gulp || sinceClose < 0 || sinceClose > TURN.jerkS) return 0;
  const side = Math.sign(squidBearing(gulp.index).azimuthRad);
  return side * TURN.jerk * Math.sin((Math.PI * sinceClose) / TURN.jerkS);
}

export function turnAt(state: AssemblyState, gulp: Gulp | null): number {
  const steering = headingRateAt(state.phase) / TURN.fullRateRadPerS;
  const towardRight = steering + homing(state) + captureJerk(gulp);
  return clamp(-towardRight, -1, 1);
}

export function motherBodyPose(
  state: AssemblyState,
  stroke: StrokeInputs,
  gulp: Gulp | null,
  shown: ShownMotion,
): WhaleBodyPose {
  const { seconds } = state.dive;
  return {
    strokePhase: stroke.phase,
    strokeAmplitude: stroke.amplitude,
    arch: shown.arch,
    rest: restAt(seconds),
    jawOpen: jawAt(gulp),
    turn: turnAt(state, gulp),
    flipper: flipperAt(seconds, shown.rollRad),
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
