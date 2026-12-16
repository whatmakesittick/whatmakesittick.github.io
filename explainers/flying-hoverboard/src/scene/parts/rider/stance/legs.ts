import { Vector3 } from 'three';
import { solveTwoBone } from '@core/rig/ik';
import { toRadians } from '@core/math';
import type { Side } from '@core/figure/retarget';
import { BOARD, RIDER } from '../../../../model/layout';
import type { BodyMeasure } from './measure';
import { OUTWARD, SIDES } from './measure';

export const BOOT_SOLE_M = 0.028;
export const KNEE_IN = 0.3;
const SOLVE_PASSES = 6;
const PROBE = 1e-4;
const UP = new Vector3(0, 1, 0);

const BINDING_DEG: Readonly<Record<Side, number>> = {
  left: BOARD.bindings.noseAngleDeg,
  right: BOARD.bindings.tailAngleDeg,
};

export interface Binding {
  readonly heading: number;
  readonly forward: Vector3;
  readonly ankle: Vector3;
  readonly centre: Vector3;
}

export interface LegTargets {
  readonly hip: Vector3;
  readonly knee: Vector3;
  readonly ankle: Vector3;
}

export interface PelvisPlace {
  readonly height: number;
  readonly back: number;
}

export function bindingOf(body: BodyMeasure, side: Side): Binding {
  const heading = toRadians(BINDING_DEG[side]);
  const forward = new Vector3(Math.sin(heading), 0, Math.cos(heading));
  const centre = new Vector3(OUTWARD[side] * BOARD.bindings.x, RIDER.soleY, 0);
  const across = new Vector3(forward.z, 0, -forward.x).multiplyScalar(OUTWARD[side]);
  const { foot } = body;
  const ankle = centre
    .clone()
    .addScaledVector(forward, -foot.centre.x)
    .addScaledVector(across, -foot.centre.z)
    .setY(RIDER.soleY + BOOT_SOLE_M + foot.ankleAboveSole);
  return { heading, forward, ankle, centre };
}

export function hipsAt(body: BodyMeasure, pelvis: Vector3, yaw: number): Record<Side, Vector3> {
  const lateral = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(body.hipHalfWidth);
  return {
    right: pelvis.clone().sub(lateral),
    left: pelvis.clone().add(lateral),
  };
}

function kneePole(binding: Binding, side: Side): Vector3 {
  return binding.forward.clone().addScaledVector(new Vector3(-OUTWARD[side], 0, 0), KNEE_IN);
}

export function solveLegTo(
  body: BodyMeasure,
  binding: Binding,
  side: Side,
  hip: Vector3,
): LegTargets {
  const knee = solveTwoBone(
    hip,
    binding.ankle,
    body.thigh,
    body.shank,
    kneePole(binding, side),
    new Vector3(),
  );
  return { hip, knee, ankle: binding.ankle.clone() };
}

export function kneeAngle(leg: LegTargets): number {
  const thigh = leg.knee.clone().sub(leg.hip);
  const shank = leg.ankle.clone().sub(leg.knee);
  return thigh.angleTo(shank);
}

export function shankLeanOf(leg: LegTargets, binding: Binding): number {
  const shin = leg.knee.clone().sub(leg.ankle);
  return Math.atan2(shin.dot(binding.forward), shin.dot(UP));
}

export function thighLeanOf(leg: LegTargets, binding: Binding): number {
  const thigh = leg.knee.clone().sub(leg.hip);
  return Math.atan2(thigh.dot(binding.forward), -thigh.dot(UP));
}

interface PlaceGoal {
  readonly knee: number;
  readonly lean: number;
  readonly yaw: number;
}

function errors(
  body: BodyMeasure,
  bindings: Readonly<Record<Side, Binding>>,
  goal: PlaceGoal,
  place: PelvisPlace,
): readonly [number, number] {
  const hips = hipsAt(body, new Vector3(0, place.height, -place.back), goal.yaw);
  let knee = 0;
  let lean = 0;
  SIDES.forEach((side) => {
    const leg = solveLegTo(body, bindings[side], side, hips[side]);
    knee += kneeAngle(leg) / SIDES.length;
    lean += shankLeanOf(leg, bindings[side]) / SIDES.length;
  });
  return [knee - goal.knee, lean - goal.lean];
}

export function placePelvis(
  body: BodyMeasure,
  bindings: Readonly<Record<Side, Binding>>,
  goal: PlaceGoal,
): PelvisPlace {
  const reach = body.thigh + body.shank;
  let place: PelvisPlace = {
    height: bindings.left.ankle.y + reach * Math.cos(goal.knee / 2),
    back: 0,
  };
  for (let pass = 0; pass < SOLVE_PASSES; pass++) {
    const [e0, e1] = errors(body, bindings, goal, place);
    const [h0, h1] = errors(body, bindings, goal, { ...place, height: place.height + PROBE });
    const [b0, b1] = errors(body, bindings, goal, { ...place, back: place.back + PROBE });
    const a = (h0 - e0) / PROBE;
    const b = (b0 - e0) / PROBE;
    const c = (h1 - e1) / PROBE;
    const d = (b1 - e1) / PROBE;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-9) break;
    place = {
      height: place.height - (d * e0 - b * e1) / det,
      back: place.back - (a * e1 - c * e0) / det,
    };
  }
  return place;
}
