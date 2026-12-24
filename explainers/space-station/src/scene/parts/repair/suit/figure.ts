import { Matrix4, Vector3 } from 'three';
import { solveTwoBone } from '@core/rig/ik';
import type { Point3 } from '../../../geometry/repair/solids';

export type Side = 1 | -1;
export const LEFT: Side = 1;
export const RIGHT: Side = -1;

export const BODY = {
  waist: 1.02,
  hip: { x: 0.112, y: -0.09 },
  thigh: 0.42,
  shin: 0.41,
  ankle: 0.1,
  shoulder: { x: 0.2, y: 0.375, z: 0.01 },
  upperArm: 0.3,
  forearm: 0.275,
  helmet: { y: 0.655, z: 0.045 },
} as const;

const GRASP = { y: 0.107, slip: 0.1, palm: 0.0195, open: 0.013, close: 0.0385 } as const;

const heldBarCentre = (radius: number) =>
  ({ y: GRASP.y - GRASP.slip * radius, z: -(GRASP.palm + radius) }) as const;

export const gripCurl = (radius: number): number =>
  1 - ((radius - GRASP.open) / (GRASP.close - GRASP.open)) * 0.36;

export interface HandTarget {
  readonly bar: Point3;
  readonly fingers: Point3;
  readonly back: Point3;
  readonly elbow: Point3;
  readonly radius: number;
  readonly curl?: number;
}

export interface FootTarget {
  readonly ankle: Point3;
  readonly toe: Point3;
  readonly knee: Point3;
}

export interface FigurePose {
  readonly waist: Point3;
  readonly lean: number;
  readonly twist: number;
  readonly hands: Readonly<Record<Side, HandTarget>>;
  readonly feet: Readonly<Record<Side, FootTarget>>;
}

export interface Limb {
  readonly root: Vector3;
  readonly joint: Vector3;
  readonly tip: Vector3;
  readonly hinge: Vector3;
}

export interface FigureJoints {
  readonly torso: Matrix4;
  readonly pelvis: Matrix4;
  readonly arms: Readonly<Record<Side, Limb>>;
  readonly legs: Readonly<Record<Side, Limb>>;
  readonly hands: Readonly<Record<Side, Matrix4>>;
  readonly feet: Readonly<Record<Side, Matrix4>>;
}

const HIP_SHARE = 0.45;

const toVector = ([x, y, z]: Point3): Vector3 => new Vector3(x, y, z);
export const toTriple = ({ x, y, z }: Vector3): Point3 => [x, y, z];

function basis(along: Point3, facing: Point3): Matrix4 {
  const y = toVector(along).normalize();
  const z = toVector(facing);
  z.addScaledVector(y, -z.dot(y)).normalize();
  return new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z);
}

function handFrame({ bar, fingers, back, radius }: HandTarget): Matrix4 {
  const frame = basis(fingers, back);
  const { y, z } = heldBarCentre(radius);
  const wrist = new Vector3(0, -y, -z).applyMatrix4(frame).add(toVector(bar));
  return frame.setPosition(wrist);
}

function footFrame({ ankle, toe, knee }: FootTarget): Matrix4 {
  const z = toVector(toe).normalize();
  const x = new Vector3(0, 1, 0).cross(z);
  if (x.lengthSq() < 1e-6) x.copy(toVector(knee)).cross(z);
  x.normalize();
  return new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z).setPosition(...ankle);
}

function limb(root: Vector3, tip: Vector3, upper: number, lower: number, pole: Point3): Limb {
  const bend = toVector(pole);
  const joint = solveTwoBone(root, tip, upper, lower, bend, new Vector3());
  const reached = tip.clone().sub(joint).setLength(lower).add(joint);
  const hinge = tip.clone().sub(root).cross(bend).normalize();
  return { root, joint, tip: reached, hinge };
}

export const pair = <T>(left: T, right: T): Record<Side, T> =>
  ({ 1: left, [-1]: right }) as Record<Side, T>;

export function bothSides<T>(make: (side: Side) => T): Record<Side, T> {
  return pair(make(LEFT), make(RIGHT));
}

const ARM_REACH = BODY.upperArm + BODY.forearm;

const trunkAt = ({ waist, lean, twist }: FigurePose, share: number): Matrix4 =>
  new Matrix4()
    .makeRotationY(twist * share)
    .multiply(new Matrix4().makeRotationX(lean * share))
    .setPosition(...waist);

const shoulderAt = (torso: Matrix4, side: Side): Vector3 =>
  new Vector3(side * BODY.shoulder.x, BODY.shoulder.y, BODY.shoulder.z).applyMatrix4(torso);

const LEAN_ROUNDS = 6;
const EASY_REACH = 0.97;

export function leanedIn(pose: FigurePose, limit: number, feetFollow: boolean): FigurePose {
  const shift = new Vector3();
  const moved = (point: Point3): Point3 => toTriple(toVector(point).add(shift));
  let next = pose;
  for (let round = 0; round < LEAN_ROUNDS; round += 1) {
    const torso = trunkAt(next, 1);
    [LEFT, RIGHT].forEach((side) => {
      const wrist = new Vector3().setFromMatrixPosition(handFrame(pose.hands[side]));
      const away = wrist.sub(shoulderAt(torso, side));
      const excess = away.length() - ARM_REACH * EASY_REACH;
      if (excess > 0) shift.addScaledVector(away.normalize(), excess / 2);
    });
    shift.clampLength(0, limit);
    next = { ...pose, waist: moved(pose.waist) };
  }
  if (!feetFollow) return next;
  const step = (foot: FootTarget): FootTarget => ({ ...foot, ankle: moved(foot.ankle) });
  return { ...next, feet: bothSides((side) => step(pose.feet[side])) };
}

export function withinReach(pose: FigurePose): FigurePose {
  const torso = trunkAt(pose, 1);
  const pulled = (side: Side): HandTarget => {
    const hand = pose.hands[side];
    const wrist = new Vector3().setFromMatrixPosition(handFrame(hand));
    const back = shoulderAt(torso, side).sub(wrist);
    const excess = back.length() - ARM_REACH;
    if (excess <= 0) return hand;
    const bar = toVector(hand.bar).add(back.setLength(excess));
    return { ...hand, bar: toTriple(bar) };
  };
  return { ...pose, hands: bothSides(pulled) };
}

export function solveFigure(pose: FigurePose): FigureJoints {
  const torso = trunkAt(pose, 1);
  const pelvis = trunkAt(pose, HIP_SHARE);
  const hands = bothSides((side) => handFrame(pose.hands[side]));
  const feet = bothSides((side) => footFrame(pose.feet[side]));
  const { hip } = BODY;
  return {
    torso,
    pelvis,
    hands,
    feet,
    arms: bothSides((side) =>
      limb(
        shoulderAt(torso, side),
        new Vector3().setFromMatrixPosition(hands[side]),
        BODY.upperArm,
        BODY.forearm,
        pose.hands[side].elbow,
      ),
    ),
    legs: bothSides((side) =>
      limb(
        new Vector3(side * hip.x, hip.y, 0).applyMatrix4(pelvis),
        new Vector3().setFromMatrixPosition(feet[side]),
        BODY.thigh,
        BODY.shin,
        pose.feet[side].knee,
      ),
    ),
  };
}
