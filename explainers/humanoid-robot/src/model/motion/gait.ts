import { toRadians } from '@core/math';
import { HALF_STRIDE, STANCE_SHARE, curveAt, wrapShare } from './gaitCurve';
import { STEP_LENGTH_M } from '../phases';
import { SHIN_M, THIGH_M } from './limbs';
import { rolledAnkleAhead } from './roll';

export interface LegShape {
  readonly thigh: number;
  readonly shin: number;
  readonly foot: number;
}

export interface LegReach {
  readonly down: number;
  readonly ahead: number;
}

const STANCE_KNEE_MIN_RAD = toRadians(34);
const HEEL_RISE_MAX_RAD = toRadians(30);
const SCAN_STEPS = 400;
const MID_STANCE = { from: 0.15, to: 0.35 } as const;

function shares(from: number, to: number): number[] {
  return Array.from({ length: SCAN_STEPS + 1 }, (_, i) => from + ((to - from) * i) / SCAN_STEPS);
}

interface Calibration {
  readonly scale: number;
  readonly tilt: number;
  readonly knee: number;
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

const HIP_MEAN_RAD = mean(shares(0, 1).map((share) => curveAt('hipFlex', share)));
const SCALE_RANGE = { low: 0.3, high: 1.5, rounds: 40 };

function hipFlex(legShare: number, scale: number): number {
  return HIP_MEAN_RAD + scale * (curveAt('hipFlex', legShare) - HIP_MEAN_RAD);
}

function rawFootPitch(legShare: number, pelvisShare: number, scale: number): number {
  return (
    hipFlex(legShare, scale) -
    curveAt('pelvisTilt', pelvisShare) -
    curveAt('kneeFlex', legShare) +
    curveAt('ankleDorsi', legShare)
  );
}

function shapeWith(legShare: number, pelvisShare: number, calibration: Calibration): LegShape {
  const { scale, tilt, knee } = calibration;
  const thigh = hipFlex(legShare, scale) - curveAt('pelvisTilt', pelvisShare) + tilt + knee / 2;
  const shin = thigh - curveAt('kneeFlex', legShare) - knee;
  return { thigh, shin, foot: shin + curveAt('ankleDorsi', legShare) + knee / 2 };
}

function calibrated(scale: number): Calibration {
  const tilt = -mean(
    shares(MID_STANCE.from, MID_STANCE.to).map((share) => rawFootPitch(share, share, scale)),
  );
  const stanceKnee = Math.min(...shares(0, STANCE_SHARE).map((s) => curveAt('kneeFlex', s)));
  return { scale, tilt, knee: Math.max(0, STANCE_KNEE_MIN_RAD - stanceKnee) };
}

function hipAhead(legShare: number, calibration: Calibration, roll: typeof Math.max): number {
  const shape = shapeWith(legShare, legShare, calibration);
  return rolledAnkleAhead(roll(shape.foot, 0)) - legReach(shape).ahead;
}

function impliedStep(calibration: Calibration): number {
  return hipAhead(HALF_STRIDE, calibration, Math.min) - hipAhead(0, calibration, Math.max);
}

function stepScale(): number {
  let { low, high } = SCALE_RANGE;
  for (let round = 0; round < SCALE_RANGE.rounds; round += 1) {
    const middle = (low + high) / 2;
    if (impliedStep(calibrated(middle)) > STEP_LENGTH_M) high = middle;
    else low = middle;
  }
  return (low + high) / 2;
}

export const CALIBRATION = calibrated(stepScale());
export const TILT_OFFSET_RAD = CALIBRATION.tilt;
export const KNEE_OFFSET_RAD = CALIBRATION.knee;

export function pelvisShareOf(legShare: number, leading: boolean): number {
  return leading ? legShare : wrapShare(legShare + HALF_STRIDE);
}

export function legShape(legShare: number, pelvisShare: number): LegShape {
  return shapeWith(legShare, pelvisShare, CALIBRATION);
}

export function legReach({ thigh, shin }: LegShape): LegReach {
  return {
    down: THIGH_M * Math.cos(thigh) + SHIN_M * Math.cos(shin),
    ahead: THIGH_M * Math.sin(thigh) + SHIN_M * Math.sin(shin),
  };
}

function footPitchAt(legShare: number): number {
  return legShape(legShare, legShare).foot;
}

const STANCE_SCAN = shares(0, STANCE_SHARE);
const FLAT_FROM = STANCE_SCAN.find((share) => footPitchAt(share) <= 0) ?? 0;
const HEEL_OFF = [...STANCE_SCAN].reverse().find((share) => footPitchAt(share) >= 0) ?? 0;

export function stanceFootPitch(legShare: number, pelvisShare: number, rolls: boolean): number {
  const pitch = legShape(legShare, pelvisShare).foot;
  if (legShare < FLAT_FROM) return Math.max(pitch, 0);
  if (legShare <= HEEL_OFF || !rolls) return 0;
  return Math.max(Math.min(pitch, 0), -HEEL_RISE_MAX_RAD);
}

export function stanceKnee(legShare: number): number {
  return curveAt('kneeFlex', legShare) + CALIBRATION.knee;
}

export const HIP_LAG_M =
  mean(
    shares(0, HALF_STRIDE).map(
      (share) => hipAhead(share, CALIBRATION, Math.max) - (share / HALF_STRIDE - 1) * STEP_LENGTH_M,
    ),
  ) -
  STEP_LENGTH_M / 2;
