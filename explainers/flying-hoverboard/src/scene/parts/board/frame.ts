import type { BufferGeometry } from 'three';
import { BOARD, LEG_POSITIONS, MOTORS } from '../../../model';
import type { MotorSpec } from '../../../model';
import { lathe, placed, roundedBox, tubeBetween } from './geometry';
import type { Plan, ProfilePoint, Vec3 } from './geometry';
import type { BoardKit } from './kit';
import { motorPieces } from './motor';
import type { MotorPieces } from './motor';
import { WEAVE_TILE_M } from './weave';

export interface ArmLine {
  motor: MotorSpec;
  root: Plan;
  direction: Plan;
  yaw: number;
}

const { arms, legs, deck } = BOARD;
const TUBE_SEGMENTS = 18;
const SIDE_ROOT_Z = 0.25;
const CORNER_TUCK = 0.05;
const END_OVERHANG = 0.03;
const BEAM_HALF = 0.39;
const CLAMP = { size: [0.07, 0.058, 0.062] as const, radius: 0.01, y: arms.y + 0.004 };
const BEAM_CLAMP_X = [0.14, -0.14];
const SIDE_CLAMP_Z = deck.width / 2 - deck.rim / 2;
const LEG_CLAMP = { size: [0.05, 0.044, 0.05] as const, y: deck.underside - 0.02, radius: 0.008 };
const LEG_TOP = deck.underside;
const FOOT_TOP = 0.03;
const FOOT_PROFILE: readonly ProfilePoint[] = [
  [0, 0],
  [0.014, 0],
  [0.019, 0.004],
  [0.0205, 0.011],
  [0.0205, FOOT_TOP],
  [legs.radius, FOOT_TOP + 0.004],
];

function yawOf([dx, dz]: Plan): number {
  return Math.atan2(-dz, dx);
}

function lineFor(motor: MotorSpec): ArmLine {
  const sx = Math.sign(motor.x);
  const sz = Math.sign(motor.z);
  if (motor.group === 'centreMotors') return line(motor, [0, 0], [sx, 0]);
  if (motor.group === 'sideMotors') return line(motor, [motor.x, sz * SIDE_ROOT_Z], [0, sz]);
  const [rootX, rootZ] = arms.cornerRoot;
  const root: Plan = [sx * rootX, sz * rootZ];
  const dx = motor.x - root[0];
  const dz = motor.z - root[1];
  const length = Math.hypot(dx, dz);
  return line(motor, root, [dx / length, dz / length]);
}

function line(motor: MotorSpec, root: Plan, direction: Plan): ArmLine {
  return { motor, root, direction, yaw: yawOf(direction) };
}

export const ARM_LINES: readonly ArmLine[] = MOTORS.map(lineFor);

function along({ root, direction }: ArmLine, distance: number, y: number = arms.y): Vec3 {
  return [root[0] + direction[0] * distance, y, root[1] + direction[1] * distance];
}

function reachOf({ root, motor }: ArmLine): number {
  return Math.hypot(motor.x - root[0], motor.z - root[1]);
}

function outerArm(arm: ArmLine): BufferGeometry[] {
  const reach = reachOf(arm);
  const start = arm.motor.group === 'cornerMotors' ? -CORNER_TUCK : 0;
  const tube = tubeBetween(
    along(arm, start),
    along(arm, reach + END_OVERHANG),
    arms.radius,
    TUBE_SEGMENTS,
    WEAVE_TILE_M,
  );
  return [tube];
}

function rootClamp(arm: ArmLine): BufferGeometry {
  const distance = arm.motor.group === 'sideMotors' ? SIDE_CLAMP_Z - SIDE_ROOT_Z : 0;
  return roundedBox(CLAMP.size, along(arm, distance, CLAMP.y), CLAMP.radius, arm.yaw);
}

function addMotor(kit: BoardKit, pieces: MotorPieces, arm: ArmLine): void {
  const { motor, yaw } = arm;
  const at: Vec3 = [motor.x, 0, motor.z];
  const { anodised, carbon, copper, steel } = kit.finishes;
  kit.add(motor.group, anodised, placed(pieces.anodised, at, yaw));
  kit.add(motor.group, carbon, placed(pieces.carbon, at, yaw));
  kit.add(motor.group, copper, placed(pieces.copper, at, yaw));
  kit.add(motor.group, steel, placed(pieces.steel, at, yaw));
  kit.add('propellers', anodised, placed(pieces.hub, at, yaw));
}

function addCentreBeam(kit: BoardKit): void {
  const beam = tubeBetween(
    [-BEAM_HALF, arms.y, 0],
    [BEAM_HALF, arms.y, 0],
    arms.radius,
    TUBE_SEGMENTS,
    WEAVE_TILE_M,
  );
  kit.add('centreMotors', kit.finishes.carbon, beam);
  BEAM_CLAMP_X.forEach((x) =>
    kit.add(
      'centreMotors',
      kit.finishes.anodised,
      roundedBox(CLAMP.size, [x, CLAMP.y, 0], CLAMP.radius),
    ),
  );
}

function addLegs(kit: BoardKit): void {
  const foot = lathe(FOOT_PROFILE, TUBE_SEGMENTS);
  LEG_POSITIONS.forEach(([x, z]) => {
    kit.add(
      'legs',
      kit.finishes.carbon,
      tubeBetween([x, FOOT_TOP, z], [x, LEG_TOP, z], legs.radius, TUBE_SEGMENTS, WEAVE_TILE_M),
    );
    kit.add('legs', kit.finishes.foot, placed(foot, [x, 0, z]));
    kit.add(
      'legs',
      kit.finishes.anodised,
      roundedBox(LEG_CLAMP.size, [x, LEG_CLAMP.y, z], LEG_CLAMP.radius),
    );
  });
  foot.dispose();
}

export function buildFrame(kit: BoardKit): void {
  const pieces = motorPieces();
  ARM_LINES.forEach((arm) => {
    if (arm.motor.group !== 'centreMotors') {
      kit.add(arm.motor.group, kit.finishes.carbon, ...outerArm(arm));
      kit.add(arm.motor.group, kit.finishes.anodised, rootClamp(arm));
    }
    addMotor(kit, pieces, arm);
  });
  addCentreBeam(kit);
  addLegs(kit);
  Object.values(pieces).forEach((piece) => piece.dispose());
}
