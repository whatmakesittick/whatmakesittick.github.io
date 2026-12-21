import { FULL_TURN, clamp, toRadians } from '@core/math';
import type { Point } from '../ids';
import { BAY, PART } from './layout';
import { SEGMENT_ENDS } from './skeleton';

export const SCREW_LEAD_M = 0.005;
export const SCREW_EFFICIENCY = 0.8;
export const KNEE_RATING_N = 8000;
export const FITTED_KNEE_RAD = toRadians(8);
export const KNEE_STROKE_RAD = toRadians(120);

export type KneeMode = 'linkage' | 'lever';

export interface LeverGeometry {
  readonly angle: number;
  readonly actuatorLength: number;
  readonly rodPin: Point;
  readonly momentArm: number;
}

export interface KneeGeometry extends LeverGeometry {
  readonly rodExtension: number;
  readonly screwTurns: number;
  readonly rockerPivot: Point;
  readonly couplerPin: Point;
  readonly shinPin: Point;
}

type Planar = readonly [y: number, z: number];

const UPPER_PIN: Planar = [BAY.upperPin[1], BAY.upperPin[2]];
const KNEE_CENTRE: Planar = [SEGMENT_ENDS.rightThigh[1], SEGMENT_ENDS.rightThigh[2]];
const SHIN_M = Math.abs(SEGMENT_ENDS.rightShin[1]);
const ROCKER_PIVOT: Planar = [-0.3319, -0.0341];
const ROCKER_ARM_M = 0.0733;
const COUPLER_M = 0.0971;
const SHIN_PIN_FROM_KNEE: Planar = [-0.0805, -0.022];
const ROD_ARM_TURN_RAD = -0.4982;
const LEVER_HORN_M = 0.031;
const LEVER_HORN_TURN_RAD = toRadians(-150);
const LEVER_HORN: Planar = [
  LEVER_HORN_M * Math.cos(LEVER_HORN_TURN_RAD),
  LEVER_HORN_M * Math.sin(LEVER_HORN_TURN_RAD),
];
const DERIVATIVE_STEP_RAD = 1e-4;
const MIN_MOMENT_ARM_M = 1e-4;
const HALF = 0.5;

export const KNEE_AXIS: Point = [0, KNEE_CENTRE[0], KNEE_CENTRE[1]];

function toPoint([y, z]: Planar): Point {
  return [0, y, z];
}

function plus(a: Planar, b: Planar): Planar {
  return [a[0] + b[0], a[1] + b[1]];
}

function minus(a: Planar, b: Planar): Planar {
  return [a[0] - b[0], a[1] - b[1]];
}

function scaled([y, z]: Planar, factor: number): Planar {
  return [y * factor, z * factor];
}

function dot(a: Planar, b: Planar): number {
  return a[0] * b[0] + a[1] * b[1];
}

function length(a: Planar): number {
  return Math.hypot(a[0], a[1]);
}

function turned([y, z]: Planar, angle: number): Planar {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [y * cos - z * sin, y * sin + z * cos];
}

function onShin(fromKnee: Planar, kneeRad: number): Planar {
  return plus(KNEE_CENTRE, turned(fromKnee, kneeRad));
}

function couplerPinFor(shinPin: Planar): Planar {
  const span = minus(shinPin, ROCKER_PIVOT);
  const reach = length(span);
  const along = (ROCKER_ARM_M ** 2 - COUPLER_M ** 2 + reach ** 2) / (2 * reach);
  const height = Math.sqrt(Math.max(ROCKER_ARM_M ** 2 - along ** 2, 0));
  const unit = scaled(span, 1 / reach);
  const across: Planar = [-unit[1], unit[0]];
  return plus(ROCKER_PIVOT, plus(scaled(unit, along), scaled(across, height)));
}

function rodDirection(couplerPin: Planar): Planar {
  const [y, z] = minus(couplerPin, ROCKER_PIVOT);
  const angle = Math.atan2(z, y) + ROD_ARM_TURN_RAD;
  return [Math.cos(angle), Math.sin(angle)];
}

function fittedRodArm(): number {
  const direction = rodDirection(couplerPinFor(onShin(SHIN_PIN_FROM_KNEE, FITTED_KNEE_RAD)));
  const toUpper = minus(UPPER_PIN, ROCKER_PIVOT);
  const along = dot(direction, toUpper);
  return along + Math.sqrt(along ** 2 - dot(toUpper, toUpper) + PART.eyeToEye ** 2);
}

const ROD_ARM_M = fittedRodArm();

function strokeAngle(kneeRad: number): number {
  return clamp(kneeRad, 0, KNEE_STROKE_RAD);
}

interface LinkagePins {
  readonly shinPin: Planar;
  readonly couplerPin: Planar;
  readonly rodPin: Planar;
}

function linkagePins(kneeRad: number): LinkagePins {
  const shinPin = onShin(SHIN_PIN_FROM_KNEE, kneeRad);
  const couplerPin = couplerPinFor(shinPin);
  const rodPin = plus(ROCKER_PIVOT, scaled(rodDirection(couplerPin), ROD_ARM_M));
  return { shinPin, couplerPin, rodPin };
}

function linkageLength(kneeRad: number): number {
  return length(minus(UPPER_PIN, linkagePins(kneeRad).rodPin));
}

function leverPin(kneeRad: number): Planar {
  return onShin(LEVER_HORN, kneeRad);
}

function leverLength(kneeRad: number): number {
  return length(minus(UPPER_PIN, leverPin(kneeRad)));
}

function momentArm(lengthAt: (kneeRad: number) => number, kneeRad: number): number {
  const ahead = lengthAt(kneeRad + DERIVATIVE_STEP_RAD);
  const behind = lengthAt(kneeRad - DERIVATIVE_STEP_RAD);
  return (Math.abs(ahead - behind) * HALF) / DERIVATIVE_STEP_RAD;
}

export function kneeLinkage(kneeRad: number): KneeGeometry {
  const angle = strokeAngle(kneeRad);
  const { shinPin, couplerPin, rodPin } = linkagePins(angle);
  const actuatorLength = length(minus(UPPER_PIN, rodPin));
  return {
    angle,
    actuatorLength,
    rodPin: toPoint(rodPin),
    momentArm: momentArm(linkageLength, angle),
    rodExtension: actuatorLength - PART.housingLength,
    screwTurns: (actuatorLength - PART.eyeToEye) / SCREW_LEAD_M,
    rockerPivot: toPoint(ROCKER_PIVOT),
    couplerPin: toPoint(couplerPin),
    shinPin: toPoint(shinPin),
  };
}

export function plainLever(kneeRad: number): LeverGeometry {
  const angle = strokeAngle(kneeRad);
  return {
    angle,
    actuatorLength: leverLength(angle),
    rodPin: toPoint(leverPin(angle)),
    momentArm: momentArm(leverLength, angle),
  };
}

export function kneeTorque(kneeRad: number, legLoadN: number): number {
  return legLoadN * SHIN_M * Math.sin(strokeAngle(kneeRad) * HALF);
}

export function kneePush(kneeRad: number, legLoadN: number, mode: KneeMode): number {
  const geometry = mode === 'linkage' ? kneeLinkage(kneeRad) : plainLever(kneeRad);
  return kneeTorque(kneeRad, legLoadN) / Math.max(geometry.momentArm, MIN_MOMENT_ARM_M);
}

export function screwPush(torqueNm: number): number {
  return (FULL_TURN * torqueNm * SCREW_EFFICIENCY) / SCREW_LEAD_M;
}
