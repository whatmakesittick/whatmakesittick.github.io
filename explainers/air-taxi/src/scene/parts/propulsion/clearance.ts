import { FULL_TURN, toRadians } from '@core/math';
import { MOTOR_UNIT } from '../../../model/layout';
import type { LinkageArm, PlanePoint } from '../../../model/linkage';
import {
  CRUISE_HUB,
  DRIVE_ARM,
  DRIVE_ARM_SIDE_OFFSET_M,
  FOLLOWER_ARM,
  linkagePose,
} from '../../../model/linkage';
import { ARM, MAST, MOTOR } from './constants';
import { aroundOf, cowlBack, insideNacelleVolume, mouthFront, nacelleRadius } from './profiles';

export type SpacePoint = readonly [a: number, y: number, z: number];

const AROUND_STEPS = 36;
const ALONG_STEPS = 12;
const SKIN_INSIDE = 0.016;
const SKIN_OUTSIDE = 0.012;

export function cowlRadius(axial: number): number {
  return nacelleRadius(axial + CRUISE_HUB[0]);
}

function toJoint(hub: PlanePoint, tilt: number, [a, b, z]: SpacePoint): SpacePoint {
  const angle = toRadians(tilt);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [hub[0] + a * cos - b * sin, hub[1] + a * sin + b * cos, z];
}

export function chinPoints(tilt: number): SpacePoint[] {
  const { hub } = linkagePose(tilt);
  const points: SpacePoint[] = [];
  for (let i = 0; i < AROUND_STEPS; i += 1) {
    const around = (i / AROUND_STEPS) * FULL_TURN;
    const back = cowlBack(around);
    for (let j = 0; j <= ALONG_STEPS; j += 1) {
      const axial = back + ((MOTOR.ringBack - back) * j) / ALONG_STEPS;
      const radius = axial <= -MOTOR_UNIT.behindHub ? cowlRadius(axial) : MOTOR_UNIT.radius;
      points.push(
        toJoint(hub, tilt, [axial, radius * Math.cos(around), radius * Math.sin(around)]),
      );
    }
  }
  return points;
}

function armPoints(arm: LinkageArm, angle: number, z: number, width: number): SpacePoint[] {
  const points: SpacePoint[] = [];
  for (let j = 0; j <= ALONG_STEPS * 2; j += 1) {
    const along = (arm.length * j) / (ALONG_STEPS * 2);
    [-1, 0, 1].forEach((edge) => {
      const across = (edge * width) / 2;
      points.push([
        arm.ground[0] + along * Math.cos(angle) - across * Math.sin(angle),
        arm.ground[1] + along * Math.sin(angle) + across * Math.cos(angle),
        z,
      ]);
    });
  }
  return points;
}

export function linkPoints(tilt: number): SpacePoint[] {
  const pose = linkagePose(tilt);
  const drive = [-1, 1].flatMap((side) =>
    armPoints(DRIVE_ARM, pose.armAngles[0], side * DRIVE_ARM_SIDE_OFFSET_M, ARM.driveWidth),
  );
  const follower = armPoints(FOLLOWER_ARM, pose.armAngles[1], 0, ARM.followerWidth);
  const mast: SpacePoint[] = [];
  const roots: PlanePoint[] = [
    [-MOTOR_UNIT.behindHub, MAST.lowRoot],
    [-MOTOR_UNIT.behindHub, MAST.highRoot],
  ];
  const pins = [DRIVE_ARM.pin, FOLLOWER_ARM.pin];
  roots.forEach((root, k) => {
    for (let j = 0; j <= ALONG_STEPS; j += 1) {
      const share = j / ALONG_STEPS;
      const a = root[0] + (pins[k][0] - root[0]) * share;
      const b = root[1] + (pins[k][1] - root[1]) * share;
      [-1, 1].forEach((side) => mast.push(toJoint(pose.hub, tilt, [a, b, side * MAST.railZ])));
    }
  });
  return [...drive, ...follower, ...mast];
}

export function crossesSkin([a, y, z]: SpacePoint): boolean {
  if (a > mouthFront(aroundOf(y, z)) + SKIN_OUTSIDE) return false;
  const radial = Math.hypot(y, z);
  const skin = nacelleRadius(a);
  return radial > skin - SKIN_INSIDE && radial < skin + SKIN_OUTSIDE;
}

export function chinInside(point: SpacePoint): boolean {
  return insideNacelleVolume(point[0], point[1], point[2], SKIN_OUTSIDE);
}
