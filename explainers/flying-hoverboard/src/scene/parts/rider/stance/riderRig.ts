import { Matrix4 } from 'three';
import type { Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { FigureRig } from '@core/figure/body/figureRig';
import type { RigArm, RigLeg, RigPose } from '@core/figure/body/figureRig';
import type { RestFrame } from '@core/figure/body/restFrame';
import type { RiderStance } from '../../../../ids';
import { measureBody } from './measure';
import type { BodyMeasure } from './measure';
import { stancePose } from './pose';
import type { StancePose } from './pose';

const BOARD_FROM_FIGURE = new Matrix4();

function local(point: Vector3, origin: Vector3): Vector3 {
  return point.clone().sub(origin);
}

function localArm(arm: RigArm, origin: Vector3): RigArm {
  return {
    ...arm,
    shoulder: local(arm.shoulder, origin),
    elbow: local(arm.elbow, origin),
    wrist: local(arm.wrist, origin),
  };
}

function localLeg(leg: RigLeg, origin: Vector3): RigLeg {
  return {
    ...leg,
    hip: local(leg.hip, origin),
    knee: local(leg.knee, origin),
    ankle: local(leg.ankle, origin),
  };
}

function localPose(pose: RigPose, origin: Vector3): RigPose {
  return {
    ...pose,
    arms: { right: localArm(pose.arms.right, origin), left: localArm(pose.arms.left, origin) },
    legs: { right: localLeg(pose.legs.right, origin), left: localLeg(pose.legs.left, origin) },
  };
}

export class RiderRig {
  readonly figure: Figure;
  readonly body: BodyMeasure;
  readonly toBoard = BOARD_FROM_FIGURE;
  private readonly rig: FigureRig;

  constructor(figure: Figure, frame: RestFrame) {
    this.figure = figure;
    this.body = measureBody(figure, frame);
    this.rig = new FigureRig(figure, new Matrix4());
    figure.pose(figure.createParameters());
  }

  pose(stance: RiderStance): StancePose {
    const pose = stancePose(this.body, stance);
    this.rig.pose(localPose(pose.rig, this.body.origin));
    return pose;
  }
}
