import { Vector3 } from 'three';
import type { Figure } from '@core/figure';
import type { RestFrame } from '@core/figure/body/restFrame';
import type { Side } from '@core/figure/retarget';

export const SIDES: readonly Side[] = ['right', 'left'];
export const PREFIX: Readonly<Record<Side, string>> = { right: 'r', left: 'l' };
export const OUTWARD: Readonly<Record<Side, number>> = { right: -1, left: 1 };

export const AXES = 3;
const SOLE_BAND_M = 0.012;
const FOOT_JOINTS = /_(foot|talocrural|subtalar|transversetarsal|ball)$/;
const FOOT_WEIGHT = 0.5;

export interface FootShape {
  readonly heading: number;
  readonly axis: Vector3;
  readonly centre: Vector3;
  readonly ankleAboveSole: number;
  readonly lengthM: number;
  readonly widthM: number;
}

export interface BodyMeasure {
  readonly origin: Vector3;
  readonly hipHalfWidth: number;
  readonly thigh: number;
  readonly shank: number;
  readonly upperArm: number;
  readonly forearm: number;
  readonly shoulderHalfWidth: number;
  readonly chord: Vector3;
  readonly shankLean: number;
  readonly foot: FootShape;
}

function joint(frame: RestFrame, side: Side, name: string): Vector3 {
  return frame.joint(`${PREFIX[side]}_${name}`);
}

function footWeights(figure: Figure): Float32Array {
  const isFoot = Array.from(
    figure.jointNames,
    (name) => name.startsWith('l_') && FOOT_JOINTS.test(name),
  );
  const { start, joints, weights } = figure.skin;
  const share = new Float32Array(figure.vertexCount);
  for (let v = 0; v < figure.vertexCount; v++) {
    for (let i = start[v]; i < start[v + 1]; i++) if (isFoot[joints[i]]) share[v] += weights[i];
  }
  return share;
}

function footShape(figure: Figure, frame: RestFrame): FootShape {
  const ankle = joint(frame, 'left', 'foot');
  const axis = joint(frame, 'left', 'ball').sub(ankle).normalize();
  const heading = Math.atan2(axis.x, axis.z);
  const forward = new Vector3(Math.sin(heading), 0, Math.cos(heading));
  const across = new Vector3(forward.z, 0, -forward.x);
  const share = footWeights(figure);
  const point = new Vector3();
  let sole = Infinity;
  const span = { back: Infinity, front: -Infinity, inner: Infinity, outer: -Infinity };
  for (let v = 0; v < figure.vertexCount; v++) {
    if (share[v] < FOOT_WEIGHT) continue;
    point.fromArray(figure.positions, v * AXES).sub(ankle);
    sole = Math.min(sole, point.y);
    span.back = Math.min(span.back, point.dot(forward));
    span.front = Math.max(span.front, point.dot(forward));
    span.inner = Math.min(span.inner, point.dot(across));
    span.outer = Math.max(span.outer, point.dot(across));
  }
  const centre = new Vector3((span.back + span.front) / 2, 0, (span.inner + span.outer) / 2);
  return {
    heading,
    axis,
    centre,
    ankleAboveSole: SOLE_BAND_M / 2 - sole,
    lengthM: span.front - span.back,
    widthM: span.outer - span.inner,
  };
}

function shankLean(frame: RestFrame): number {
  const shin = joint(frame, 'left', 'lowleg').sub(joint(frame, 'left', 'foot'));
  const axis = joint(frame, 'left', 'ball')
    .sub(joint(frame, 'left', 'foot'))
    .setY(0)
    .normalize();
  return Math.atan2(shin.dot(axis), shin.y);
}

export function measureBody(figure: Figure, frame: RestFrame): BodyMeasure {
  const hips = joint(frame, 'right', 'upleg')
    .add(joint(frame, 'left', 'upleg'))
    .multiplyScalar(0.5);
  const shoulders = joint(frame, 'right', 'uparm')
    .add(joint(frame, 'left', 'uparm'))
    .multiplyScalar(0.5);
  const distance = (side: Side, from: string, to: string): number =>
    joint(frame, side, from).distanceTo(joint(frame, side, to));
  return {
    origin: shoulders.clone(),
    hipHalfWidth: joint(frame, 'left', 'upleg').x,
    thigh: distance('left', 'upleg', 'lowleg'),
    shank: distance('left', 'lowleg', 'foot'),
    upperArm: distance('left', 'uparm', 'lowarm'),
    forearm: distance('left', 'lowarm', 'wrist'),
    shoulderHalfWidth: joint(frame, 'left', 'uparm').x,
    chord: shoulders.sub(hips),
    shankLean: shankLean(frame),
    foot: footShape(figure, frame),
  };
}
