import { Quaternion, Vector3 } from 'three';
import type { RigArm, RigLeg, RigPose } from '@core/figure/body/figureRig';
import type { Side } from '@core/figure/retarget';
import { toRadians } from '@core/math';
import type { RiderStance } from '../../../../ids';
import type { BodyMeasure } from './measure';
import { OUTWARD, SIDES } from './measure';
import { bindingOf, hipsAt, placePelvis, solveLegTo, thighLeanOf } from './legs';
import type { Binding, LegTargets } from './legs';

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);
const DOWN = new Vector3(0, -1, 0);

export const STANCE_RIG = {
  pelvisYawShare: 0.4,
  pelvisTiltShare: 0.5,
  pelvisShift: 1,
  trunkShift: 0.8,
  forearmLift: 0.2,
  wristDrop: toRadians(6),
  palmBack: 0.1,
  palmIn: 0.45,
  armShiftX: 3,
  armShiftZ: 3,
  curl: 0.75,
} as const;

export interface StancePose {
  readonly rig: RigPose;
  readonly legs: Readonly<Record<Side, LegTargets>>;
  readonly bindings: Readonly<Record<Side, Binding>>;
}

function about(axis: Vector3, angle: number): Quaternion {
  return new Quaternion().setFromAxisAngle(axis, angle);
}

function turned(yaw: number, pitch: number): Quaternion {
  return about(Y_AXIS, yaw).multiply(about(X_AXIS, pitch));
}

function orthogonal(vector: Vector3, to: Vector3): Vector3 {
  return vector.clone().addScaledVector(to, -vector.dot(to)).normalize();
}

interface ArmFrame {
  readonly centre: Vector3;
  readonly chest: Quaternion;
  readonly halfWidth: number;
}

function rigArm(body: BodyMeasure, frame: ArmFrame, side: Side, stance: RiderStance): RigArm {
  const rig = STANCE_RIG;
  const sign = OUTWARD[side];
  const lateral = X_AXIS.clone().applyQuaternion(frame.chest);
  const up = Y_AXIS.clone().applyQuaternion(frame.chest);
  const forward = new Vector3(0, 0, 1).applyQuaternion(frame.chest);
  const shoulder = frame.centre.clone().addScaledVector(lateral, sign * frame.halfWidth);
  const arm = stance.arms[side];
  const spread = arm.out - sign * rig.armShiftX * stance.shift[0];
  const flex = arm.flex - rig.armShiftZ * stance.shift[1];
  const upper = lateral
    .clone()
    .multiplyScalar(sign * Math.sin(spread))
    .addScaledVector(up, -Math.cos(spread) * Math.cos(flex))
    .addScaledVector(forward, Math.cos(spread) * Math.sin(flex))
    .normalize();
  const elbow = shoulder.clone().addScaledVector(upper, body.upperArm);
  const lift = orthogonal(forward.clone().addScaledVector(up, rig.forearmLift), upper);
  const fore = upper
    .clone()
    .multiplyScalar(Math.cos(arm.bend))
    .addScaledVector(lift, Math.sin(arm.bend));
  const wrist = elbow.clone().addScaledVector(fore, body.forearm);
  const drop = orthogonal(DOWN, fore);
  const handAxis = fore
    .clone()
    .multiplyScalar(Math.cos(rig.wristDrop))
    .addScaledVector(drop, Math.sin(rig.wristDrop));
  const palmGoal = DOWN.clone()
    .addScaledVector(forward, -rig.palmBack)
    .addScaledVector(lateral, -sign * rig.palmIn);
  return {
    shoulder,
    elbow,
    wrist,
    handAxis,
    palm: orthogonal(palmGoal, handAxis),
    curl: rig.curl,
  };
}

function rigLeg(body: BodyMeasure, leg: LegTargets, binding: Binding, side: Side): RigLeg {
  const rest = body.foot.axis.clone();
  if (side === 'right') rest.x = -rest.x;
  const restHeading = Math.atan2(rest.x, rest.z);
  return {
    hip: leg.hip,
    knee: leg.knee,
    ankle: leg.ankle,
    footAxis: rest.applyAxisAngle(Y_AXIS, binding.heading - restHeading),
    sole: DOWN.clone(),
  };
}

function headTurn({ torsoYaw, head }: RiderStance): Quaternion {
  return about(X_AXIS, -head.levelRoll)
    .multiply(about(Z_AXIS, head.levelTilt))
    .multiply(turned(torsoYaw + head.yaw, head.down));
}

export function stancePose(body: BodyMeasure, stance: RiderStance): StancePose {
  const rig = STANCE_RIG;
  const bindings = { right: bindingOf(body, 'right'), left: bindingOf(body, 'left') };
  const pelvisYaw = rig.pelvisYawShare * stance.torsoYaw;
  const leanGoal = body.shankLean + stance.ankle;
  const place = placePelvis(body, bindings, {
    knee: stance.knee,
    lean: leanGoal,
    yaw: pelvisYaw,
  });
  const [shiftX, shiftZ] = stance.shift;
  const pelvis = new Vector3(
    rig.pelvisShift * shiftX,
    place.height,
    rig.pelvisShift * shiftZ - place.back,
  );
  const hips = hipsAt(body, pelvis, pelvisYaw);
  const legs = {
    right: solveLegTo(body, bindings.right, 'right', hips.right),
    left: solveLegTo(body, bindings.left, 'left', hips.left),
  };
  const thighLean =
    SIDES.reduce((sum, side) => sum + thighLeanOf(legs[side], bindings[side]), 0) / SIDES.length;
  const trunkLean = stance.hip - thighLean;
  const sway = about(Z_AXIS, -stance.lean);
  const chest = sway.clone().multiply(turned(stance.torsoYaw, trunkLean));
  const centre = body.chord
    .clone()
    .applyQuaternion(chest)
    .add(pelvis)
    .add(new Vector3(rig.trunkShift * shiftX, 0, rig.trunkShift * shiftZ));
  const frame: ArmFrame = { centre, chest, halfWidth: body.shoulderHalfWidth };
  const pelvisUp = body.chord
    .clone()
    .normalize()
    .applyQuaternion(turned(pelvisYaw, rig.pelvisTiltShare * trunkLean))
    .applyAxisAngle(Z_AXIS, -rig.pelvisTiltShare * stance.lean);
  return {
    rig: {
      arms: {
        right: rigArm(body, frame, 'right', stance),
        left: rigArm(body, frame, 'left', stance),
      },
      legs: {
        right: rigLeg(body, legs.right, bindings.right, 'right'),
        left: rigLeg(body, legs.left, bindings.left, 'left'),
      },
      head: headTurn(stance),
      pelvisUp,
    },
    legs,
    bindings,
  };
}
