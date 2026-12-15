import type { Vector3 } from 'three';
import { Matrix4 } from 'three';
import type { PlanOffset, Point } from '../../../ids';
import { PROP_RADIUS_M } from '../../../model/constants';
import { BOARD, LEG_POSITIONS, MOTORS, PROP_Y } from '../../../model/layout';
import type { Span } from './constants';

export interface Capsule {
  a: Point;
  b: Point;
  radius: number;
  alpha: number;
  follow: Span;
  motor: number;
}

export interface PlanEdge {
  nx: number;
  nz: number;
  offset: number;
}

const NONE = -1;
const STILL: Span = [0, 0];
const KNEE: Span = [0, 0.5];
const HIP: Span = [0.5, 1];
const BODY: Span = [1, 1];
const ARM_RADIUS = 0.026;
const STACK_RADIUS = 0.055;
const STACK_BOTTOM = BOARD.motor.canBottom;
const STACK_TOP = BOARD.controller.bottom + BOARD.controller.height;
const LEG_RADIUS = 0.02;
const SIDE_ARM_ROOT_Z = BOARD.deck.width / 2 - BOARD.deck.rim;

function capsule(a: Point, b: Point, radius: number, follow = STILL, motor = NONE): Capsule {
  return { a, b, radius, alpha: 1, follow, motor };
}

function mirrored(make: (side: number) => Capsule): Capsule[] {
  return [1, -1].map(make);
}

function armOf(x: number, z: number): Capsule {
  const y = BOARD.arms.y;
  const sideZ = Math.sign(z);
  const [rootX, rootZ] = BOARD.arms.cornerRoot;
  const corner = Math.abs(x) > rootX;
  const root: Point = corner
    ? [Math.sign(x) * rootX, y, sideZ * rootZ]
    : [x, y, sideZ * SIDE_ARM_ROOT_Z];
  return capsule(root, [x, y, z], ARM_RADIUS);
}

function boardCapsules(): Capsule[] {
  const plate = BOARD.centrePlate;
  const [batteryX, batteryY, batteryZ] = BOARD.battery.size;
  const plateY = BOARD.deck.underside;
  const top = BOARD.deck.top;
  return [
    capsule(
      [-plate.length / 2 + plate.width / 2, plateY, 0],
      [plate.length / 2 - plate.width / 2, plateY, 0],
      plate.width / 2,
    ),
    capsule([0, top, 0], [0, top + batteryY, 0], Math.min(batteryX, batteryZ) / 2),
    ...MOTORS.filter((motor) => motor.z !== 0).map((motor) => armOf(motor.x, motor.z)),
    ...MOTORS.map((motor) =>
      capsule([motor.x, STACK_BOTTOM, motor.z], [motor.x, STACK_TOP, motor.z], STACK_RADIUS),
    ),
    ...MOTORS.map((motor, index) =>
      capsule([motor.x, PROP_Y, motor.z], [motor.x, PROP_Y, motor.z], PROP_RADIUS_M, STILL, index),
    ),
    ...LEG_POSITIONS.map(([x, z]) => capsule([x, 0, z], [x, BOARD.deck.underside, z], LEG_RADIUS)),
  ];
}

const RIDER_JOINTS = {
  ankle: [0.27, 0.68, 0],
  knee: [0.24, 1.06, 0.13],
  hip: [0.11, 1.47, 0],
  pelvis: [0, 1.5, -0.02],
  chest: [0, 1.86, -0.03],
  shoulder: [0.19, 1.92, -0.02],
  hand: [0.52, 1.46, 0.06],
  head: [0, 2.21, 0],
} as const satisfies Record<string, Point>;

const RIDER_RADII = {
  shin: 0.065,
  thigh: 0.085,
  torso: 0.15,
  shoulders: 0.075,
  arm: 0.045,
  head: 0.125,
} as const;

function side(point: Point, sign: number): Point {
  return [point[0] * sign, point[1], point[2]];
}

function riderCapsules(): Capsule[] {
  const joint = RIDER_JOINTS;
  const radius = RIDER_RADII;
  return [
    ...mirrored((sign) =>
      capsule(side(joint.ankle, sign), side(joint.knee, sign), radius.shin, KNEE),
    ),
    ...mirrored((sign) =>
      capsule(side(joint.knee, sign), side(joint.hip, sign), radius.thigh, HIP),
    ),
    capsule(joint.pelvis, joint.chest, radius.torso, BODY),
    capsule(side(joint.shoulder, -1), joint.shoulder, radius.shoulders, BODY),
    ...mirrored((sign) =>
      capsule(side(joint.shoulder, sign), side(joint.hand, sign), radius.arm, BODY),
    ),
    capsule(joint.head, joint.head, radius.head, BODY),
  ];
}

export function silhouette(): Capsule[] {
  return [...riderCapsules(), ...boardCapsules()];
}

export function deckOutline(): PlanOffset[] {
  const { length, width, endWidth } = BOARD.deck;
  const end = length / 2;
  return [
    [end, endWidth / 2],
    [0, width / 2],
    [-end, endWidth / 2],
    [-end, -endWidth / 2],
    [0, -width / 2],
    [end, -endWidth / 2],
  ];
}

export function planeProjection(toLight: Vector3, planeY: number, target = new Matrix4()): Matrix4 {
  const slopeX = toLight.x / toLight.y;
  const slopeZ = toLight.z / toLight.y;
  return target.set(
    1,
    -slopeX,
    0,
    slopeX * planeY,
    0,
    0,
    0,
    planeY,
    0,
    -slopeZ,
    1,
    slopeZ * planeY,
    0,
    0,
    0,
    1,
  );
}

export function shiftedPoint(
  point: Point,
  shift: PlanOffset,
  follow: number,
  target: Vector3,
): Vector3 {
  return target.set(point[0] + shift[0] * follow, point[1], point[2] + shift[1] * follow);
}

export function planEdges(corners: readonly Vector3[], target: PlanEdge[]): PlanEdge[] {
  const centreX = corners.reduce((sum, corner) => sum + corner.x, 0) / corners.length;
  const centreZ = corners.reduce((sum, corner) => sum + corner.z, 0) / corners.length;
  corners.forEach((from, index) => {
    const to = corners[(index + 1) % corners.length];
    const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
    let nx = (to.z - from.z) / length;
    let nz = -(to.x - from.x) / length;
    if (nx * (centreX - from.x) + nz * (centreZ - from.z) > 0) {
      nx = -nx;
      nz = -nz;
    }
    target[index] = { nx, nz, offset: nx * from.x + nz * from.z };
  });
  return target;
}

export function planDistance(edges: readonly PlanEdge[], x: number, z: number): number {
  return Math.max(...edges.map((edge) => edge.nx * x + edge.nz * z - edge.offset));
}
