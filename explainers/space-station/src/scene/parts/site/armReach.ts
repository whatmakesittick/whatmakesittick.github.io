import { Matrix4, Vector3 } from 'three';
import { lerp, smoothstep } from '@core/math';
import { solveTwoBone } from '@core/rig/ik';
import { spot } from '../../geometry/repair/solids';
import type { ScenePoint } from '../../../model/frame';
import { ARM_BOOM, BOOM_SPACING, WRIST_IN_HAND } from '../repair/dimensions';
import type { ArmJoints } from '../repair/arm';
import { mixFrames, shifted } from './frames';
import { SCENE_IN_BAY, inBay, wayInBay } from './place';
import { WHEN } from './when';

export const SHOULDER = inBay([3.6, 1.123, 4.868]);
const BASE = SCENE_IN_BAY.clone().setPosition(inBay([2.5, 0.4, 4.2]));
const PARKED = {
  elbow: [6.16, 6.25, 9.07],
  wrist: [5.44, 1.14, 13.86],
  hand: [-0.35, -0.2, 0.91],
} as const satisfies Record<string, ScenePoint>;
const WORKING_POLE = wayInBay([0.6, 0.8, 0]);
const REST = 0.2;
const TRIP = {
  out: [WHEN.firstWalk.come[0] - REST - 2.8, WHEN.firstWalk.come[0] - REST],
  home: [WHEN.secondWalk.leave[1] + REST, WHEN.secondWalk.leave[1] + REST + 4.2],
} as const;
const AROUND_SHOULDER = wayInBay([1, 0.35, 0]).multiplyScalar(5.5);
const ROUNDS = 5;

export interface ArmGoal {
  readonly hand: Matrix4;
  readonly pole: Vector3;
}

function frameAlong(from: Vector3, to: Vector3, axis: Vector3): Matrix4 {
  const y = to.clone().sub(from).normalize();
  const x = axis.clone().addScaledVector(y, -axis.dot(y)).normalize();
  return new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)).setPosition(from);
}

export const wristOf = (hand: Matrix4): Vector3 => new Vector3(...WRIST_IN_HAND).applyMatrix4(hand);

export function reachFor({ hand, pole }: ArmGoal): ArmJoints {
  const wrist = wristOf(hand);
  const aim = wrist.clone();
  const elbow = new Vector3();
  const hinge = new Vector3();
  for (let round = 0; round < ROUNDS; round += 1) {
    solveTwoBone(SHOULDER, aim, ARM_BOOM, ARM_BOOM, pole, elbow);
    hinge.crossVectors(pole, aim.sub(SHOULDER)).normalize();
    aim.copy(wrist).addScaledVector(hinge, -BOOM_SPACING);
  }
  const beside = elbow.clone().addScaledVector(hinge, BOOM_SPACING);
  return {
    upper: frameAlong(SHOULDER, elbow, hinge),
    fore: frameAlong(beside, wrist, hinge),
    hand,
    base: BASE,
  };
}

function parkedHand(): Matrix4 {
  const way = wayInBay(PARKED.hand);
  const hand = frameAlong(new Vector3(), way, wayInBay([0, 1, 0]));
  return hand.setPosition(inBay(PARKED.wrist).sub(wristOf(hand)));
}

const middle = inBay(PARKED.wrist).add(SHOULDER).multiplyScalar(0.5);
const PARKED_GOAL: ArmGoal = {
  hand: parkedHand(),
  pole: inBay(PARKED.elbow).sub(middle).normalize(),
};

const PLATE_TURNS_AT = -0.1;
const HAND_BACK = spot([0, -0.56, -0.12], 1.42).multiply(spot([0, 0.76, 0.545]));

const handUnder = (body: Matrix4, yaw: number): Matrix4 =>
  body
    .clone()
    .multiply(spot([0, 0, PLATE_TURNS_AT], 0, yaw))
    .multiply(spot([0, 0, -PLATE_TURNS_AT]))
    .multiply(HAND_BACK);

const armOut = (phase: number): number =>
  smoothstep(phase, ...TRIP.out) * (1 - smoothstep(phase, ...TRIP.home));

export function armGoalAt(phase: number, body: Matrix4, yaw: number): ArmGoal {
  const out = armOut(phase);
  if (out >= 1) return { hand: handUnder(body, yaw), pole: WORKING_POLE };
  const hand = mixFrames(PARKED_GOAL.hand, handUnder(body, yaw), out);
  const around = AROUND_SHOULDER.clone().multiplyScalar(Math.sin(out * Math.PI));
  return {
    hand: shifted(hand, around),
    pole: PARKED_GOAL.pole
      .clone()
      .lerp(WORKING_POLE, lerp(0, 1, out))
      .normalize(),
  };
}
