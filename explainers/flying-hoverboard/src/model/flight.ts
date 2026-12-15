import { clamp, smoothstep, toRadians } from '@core/math';
import { PHASE_IDS } from '../ids';
import type {
  FlightReading,
  MomentId,
  MotorsChoice,
  PhaseId,
  PlanOffset,
  RiderStance,
} from '../ids';
import { allocate, blendThrusts } from './allocate';
import {
  CRUISE_M,
  CRUISE_MS,
  DISC_AREA_M2,
  DRAG_AREA_M2,
  G,
  HOVER_M,
  HOVER_REV_S,
  MOTOR_COUNT,
  MOTOR_MAX_KGF,
  MOTOR_STOP_S,
  PROP_AREA_M2,
  REV_REFERENCE_KGF,
  RHO,
  SPIN_DOWN_S,
  STOP_RAMP_S,
  STOPPED_MOTOR,
  WOBBLE_DIP_M,
  WOBBLE_RAD,
  WOBBLE_SETTLE_S,
} from './constants';
import { electricPowerW, groundEffect, totalMassKg, wakeSpeed } from './hover';
import { MOTORS, PROP_Y, WATER_Y, comHeight, surfaceAt } from './layout';

export interface PhaseRange {
  start: number;
  end: number;
}

export const CYCLE_SECONDS = 68;

export const PHASE_RANGES: Readonly<Record<PhaseId, PhaseRange>> = {
  spinUp: { start: 0, end: 4 },
  liftOff: { start: 4, end: 9 },
  hover: { start: 9, end: 16 },
  lean: { start: 16, end: 23 },
  cruise: { start: 23, end: 51 },
  brake: { start: 51, end: 56 },
  landing: { start: 56, end: 68 },
};

export const LANDING_HOLD_END_S = 58;
export const TOUCHDOWN_S = 64;
export const SPIN_DOWN_END_S = CYCLE_SECONDS;

export const MOMENTS: Readonly<Record<MomentId, number>> = {
  liftOff: PHASE_RANGES.liftOff.start,
  motorStops: MOTOR_STOP_S,
  leanStart: PHASE_RANGES.lean.start,
  cruising: PHASE_RANGES.cruise.start,
  brakeStart: PHASE_RANGES.brake.start,
  touchdown: TOUCHDOWN_S,
};

interface ShiftWave {
  period: number;
  hover: number;
  flight: number;
}

const SHIFT_WAVES: Readonly<Record<'x' | 'z', ShiftWave>> = {
  z: { period: 3.5, hover: 0.04, flight: 0.025 },
  x: { period: 5, hover: 0.02, flight: 0.015 },
};
const SHIFT_ORIGIN_S = PHASE_RANGES.hover.start;
const SHIFT_RAMP_S = 2;
const HOVER_BLEND_S = 1;
const STANCE = {
  knee: toRadians(30),
  kneePerLoad: toRadians(3) / 0.05,
  hip: toRadians(22),
  ankle: toRadians(12),
  armsOut: toRadians(35),
  armsOutReach: toRadians(7),
  torsoYaw: toRadians(20),
  headYaw: toRadians(50),
} as const;
const FULL_TURN = Math.PI * 2;
const WOBBLE_PEAK_S = WOBBLE_SETTLE_S / 4;
const REFERENCE_THRUST_N = REV_REFERENCE_KGF * G;
const WAKE_GAP_START_M = 0.5;
const WAKE_GAP_SPAN_M = 5.5;

export function clampSeconds(seconds: number): number {
  return clamp(seconds, 0, CYCLE_SECONDS);
}

export function phaseAt(seconds: number): PhaseId {
  const time = clampSeconds(seconds);
  return PHASE_IDS.find((id) => time < PHASE_RANGES[id].end) ?? 'landing';
}

function smootherstep(share: number): number {
  const u = clamp(share, 0, 1);
  return u * u * u * (10 - 15 * u + 6 * u * u);
}

function smootherSlope(share: number): number {
  if (share <= 0 || share >= 1) return 0;
  return 30 * share * share * (1 - share) * (1 - share);
}

function smootherCurve(share: number): number {
  if (share <= 0 || share >= 1) return 0;
  return 60 * share * (1 - share) * (1 - 2 * share);
}

function smoothSlope(share: number): number {
  if (share <= 0 || share >= 1) return 0;
  return 6 * share * (1 - share);
}

function shareIn(seconds: number, range: PhaseRange): number {
  return clamp((seconds - range.start) / (range.end - range.start), 0, 1);
}

const LEAN = PHASE_RANGES.lean;
const BRAKE = PHASE_RANGES.brake;
const LIFT = PHASE_RANGES.liftOff;
const DESCENT: PhaseRange = { start: LANDING_HOLD_END_S, end: TOUCHDOWN_S };
const LEAN_SECONDS = LEAN.end - LEAN.start;
const BRAKE_SECONDS = BRAKE.end - BRAKE.start;
const LIFT_SECONDS = LIFT.end - LIFT.start;
const DESCENT_SECONDS = DESCENT.end - DESCENT.start;

export function speedAt(seconds: number): number {
  const time = clampSeconds(seconds);
  if (time < LEAN.start) return 0;
  if (time < LEAN.end) return CRUISE_MS * smoothstep(shareIn(time, LEAN));
  if (time < BRAKE.start) return CRUISE_MS;
  if (time < BRAKE.end) return CRUISE_MS * (1 - smoothstep(shareIn(time, BRAKE)));
  return 0;
}

export function accelerationAt(seconds: number): number {
  const time = clampSeconds(seconds);
  if (time > LEAN.start && time < LEAN.end)
    return (CRUISE_MS * smoothSlope(shareIn(time, LEAN))) / LEAN_SECONDS;
  if (time > BRAKE.start && time < BRAKE.end)
    return (-CRUISE_MS * smoothSlope(shareIn(time, BRAKE))) / BRAKE_SECONDS;
  return 0;
}

function smoothIntegral(share: number): number {
  return share ** 3 - share ** 4 / 2;
}

export const LEAN_DISTANCE_M = CRUISE_MS * LEAN_SECONDS * smoothIntegral(1);
export const BRAKE_START_X = LEAN_DISTANCE_M + CRUISE_MS * (BRAKE.start - LEAN.end);
export const LANDING_X = BRAKE_START_X + CRUISE_MS * BRAKE_SECONDS * (1 - smoothIntegral(1));

export function distanceAt(seconds: number): number {
  const time = clampSeconds(seconds);
  if (time < LEAN.start) return 0;
  if (time < LEAN.end) return CRUISE_MS * LEAN_SECONDS * smoothIntegral(shareIn(time, LEAN));
  if (time < BRAKE.start) return LEAN_DISTANCE_M + CRUISE_MS * (time - LEAN.end);
  if (time < BRAKE.end) {
    const share = shareIn(time, BRAKE);
    return BRAKE_START_X + CRUISE_MS * BRAKE_SECONDS * (share - smoothIntegral(share));
  }
  return LANDING_X;
}

export function heightAt(seconds: number): number {
  const time = clampSeconds(seconds);
  if (time < LIFT.start) return 0;
  if (time < LIFT.end) return HOVER_M * smootherstep(shareIn(time, LIFT));
  if (time < LEAN.start) return HOVER_M;
  if (time < LEAN.end) return HOVER_M - (HOVER_M - CRUISE_M) * smootherstep(shareIn(time, LEAN));
  if (time < DESCENT.start) return CRUISE_M;
  if (time < DESCENT.end) return CRUISE_M * (1 - smootherstep(shareIn(time, DESCENT)));
  return 0;
}

export function climbRateAt(seconds: number): number {
  const time = clampSeconds(seconds);
  if (time > LIFT.start && time < LIFT.end)
    return (HOVER_M * smootherSlope(shareIn(time, LIFT))) / LIFT_SECONDS;
  if (time > LEAN.start && time < LEAN.end)
    return (-(HOVER_M - CRUISE_M) * smootherSlope(shareIn(time, LEAN))) / LEAN_SECONDS;
  if (time > DESCENT.start && time < DESCENT.end)
    return (-CRUISE_M * smootherSlope(shareIn(time, DESCENT))) / DESCENT_SECONDS;
  return 0;
}

export function verticalAccelerationAt(seconds: number): number {
  const time = clampSeconds(seconds);
  if (time > LIFT.start && time < LIFT.end)
    return (HOVER_M * smootherCurve(shareIn(time, LIFT))) / LIFT_SECONDS ** 2;
  if (time > LEAN.start && time < LEAN.end)
    return (-(HOVER_M - CRUISE_M) * smootherCurve(shareIn(time, LEAN))) / LEAN_SECONDS ** 2;
  if (time > DESCENT.start && time < DESCENT.end)
    return (-CRUISE_M * smootherCurve(shareIn(time, DESCENT))) / DESCENT_SECONDS ** 2;
  return 0;
}

export function isOnGround(seconds: number): boolean {
  const time = clampSeconds(seconds);
  return time < LIFT.start || time >= TOUCHDOWN_S;
}

function airborneEnvelope(time: number): number {
  return (
    smoothstep(time, LIFT.start, LIFT.start + SHIFT_RAMP_S) *
    (1 - smoothstep(time, TOUCHDOWN_S - SHIFT_RAMP_S, TOUCHDOWN_S))
  );
}

function hoverEnvelope(time: number): number {
  const hover = PHASE_RANGES.hover;
  return (
    smoothstep(time, hover.start - HOVER_BLEND_S, hover.start) *
    (1 - smoothstep(time, hover.end, hover.end + HOVER_BLEND_S))
  );
}

export function riderShiftAt(seconds: number): PlanOffset {
  const time = clampSeconds(seconds);
  const airborne = airborneEnvelope(time);
  const hover = hoverEnvelope(time);
  const wave = (spec: ShiftWave): number =>
    airborne *
    (spec.flight + (spec.hover - spec.flight) * hover) *
    Math.sin((FULL_TURN * (time - SHIFT_ORIGIN_S)) / spec.period);
  return [wave(SHIFT_WAVES.x), wave(SHIFT_WAVES.z)];
}

export function stoppedAt(seconds: number, motors: MotorsChoice): number | null {
  return motors === 'oneOut' && clampSeconds(seconds) >= MOTOR_STOP_S ? STOPPED_MOTOR : null;
}

export function wobbleAt(seconds: number, motors: MotorsChoice): number {
  const since = clampSeconds(seconds) - MOTOR_STOP_S;
  if (motors !== 'oneOut' || since <= 0) return 0;
  const ratio = since / WOBBLE_PEAK_S;
  return ratio * Math.exp(1 - ratio);
}

const STOPPED_PLAN = MOTORS[STOPPED_MOTOR];
const STOPPED_REACH = Math.hypot(STOPPED_PLAN.x, STOPPED_PLAN.z);

function thrustTotalN(time: number, massKg: number): { thrust: number; tilt: number } {
  const weight = massKg * G;
  if (time < LIFT.start) return { thrust: weight * smoothstep(time, 0, LIFT.start), tilt: 0 };
  if (time >= TOUCHDOWN_S)
    return { thrust: weight * (1 - smoothstep(time, TOUCHDOWN_S, SPIN_DOWN_END_S)), tilt: 0 };
  const speed = speedAt(time);
  const forward = massKg * accelerationAt(time) + 0.5 * RHO * DRAG_AREA_M2 * speed * speed;
  const up = massKg * (G + verticalAccelerationAt(time));
  return { thrust: Math.hypot(forward, up), tilt: Math.atan2(forward, up) };
}

function motorThrusts(
  time: number,
  totalN: number,
  com: PlanOffset,
  motors: MotorsChoice,
): readonly number[] {
  const even = allocate(totalN, com, null);
  if (stoppedAt(time, motors) === null) return even;
  const share = smoothstep(time, MOTOR_STOP_S, MOTOR_STOP_S + STOP_RAMP_S);
  return blendThrusts(even, allocate(totalN, com, STOPPED_MOTOR), share);
}

function propRates(
  time: number,
  thrusts: readonly number[],
  stopped: number | null,
): readonly number[] {
  return thrusts.map((thrust, index) => {
    const rate = HOVER_REV_S * Math.sqrt(Math.max(thrust, 0) / REFERENCE_THRUST_N);
    if (index !== stopped) return rate;
    const evenRate =
      HOVER_REV_S *
      Math.sqrt(thrusts.reduce((sum, value) => sum + value, 0) / MOTOR_COUNT / REFERENCE_THRUST_N);
    return evenRate * (1 - smoothstep(time, MOTOR_STOP_S, MOTOR_STOP_S + SPIN_DOWN_S));
  });
}

export function stanceAt(loadFactor: number, shift: PlanOffset): RiderStance {
  const reach = clamp(Math.hypot(shift[0], shift[1]) / SHIFT_WAVES.z.hover, 0, 1);
  return {
    shift,
    knee: STANCE.knee + STANCE.kneePerLoad * Math.max(loadFactor - 1, 0),
    hip: STANCE.hip,
    ankle: STANCE.ankle,
    armsOut: STANCE.armsOut + STANCE.armsOutReach * reach,
    torsoYaw: STANCE.torsoYaw,
    headYaw: STANCE.headYaw,
  };
}

export function flightAt(seconds: number, riderKg: number, motors: MotorsChoice): FlightReading {
  const time = clampSeconds(seconds);
  const massKg = totalMassKg(riderKg);
  const weight = massKg * G;
  const onGround = isOnGround(time);
  const { thrust, tilt: pathTilt } = thrustTotalN(time, massKg);
  const shift = riderShiftAt(time);
  const share = riderKg / massKg;
  const com: PlanOffset = [shift[0] * share, shift[1] * share];
  const stopped = stoppedAt(time, motors);
  const thrusts = motorThrusts(time, thrust, com, motors);
  const wobble = wobbleAt(time, motors);
  const distance = distanceAt(time);
  const surface = surfaceAt(distance);
  const height = heightAt(time) - WOBBLE_DIP_M * wobble;
  const surfaceGap = heightAt(time) + PROP_Y - (surface === 'water' ? WATER_Y : 0);
  const effect = groundEffect(surfaceGap);
  const centre = comHeight(riderKg);
  const spinning = thrust > 0;
  const activeArea = DISC_AREA_M2 - (stopped === null ? 0 : PROP_AREA_M2);
  return {
    phase: phaseAt(time),
    position: [distance, height + centre, 0],
    comHeight: centre,
    tilt: pathTilt + (WOBBLE_RAD * wobble * STOPPED_PLAN.x) / STOPPED_REACH,
    roll: (WOBBLE_RAD * wobble * STOPPED_PLAN.z) / STOPPED_REACH,
    height,
    speed: speedAt(time),
    distance,
    onGround,
    thrustN: thrust,
    maxThrustN: (MOTOR_COUNT - (stopped === null ? 0 : 1)) * MOTOR_MAX_KGF * G,
    motorThrustsN: thrusts,
    motorShares: thrusts.map((value) => value / (MOTOR_MAX_KGF * G)),
    propRevPerSecond: propRates(time, thrusts, stopped),
    stopped,
    powerW: electricPowerW(thrusts, surfaceGap),
    wakeSpeed: wakeSpeed(thrust, activeArea),
    surface,
    surfaceGap,
    wakeOnSurface: spinning
      ? clamp(1 - (surfaceGap - WAKE_GAP_START_M) / WAKE_GAP_SPAN_M, 0, 1) *
        clamp(thrust / weight, 0, 1)
      : 0,
    groundEffect: effect,
    riderShift: shift,
    stance: stanceAt(onGround ? 1 : thrust / weight, shift),
  };
}
