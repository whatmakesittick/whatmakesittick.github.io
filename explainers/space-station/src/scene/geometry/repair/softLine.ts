import { Vector3 } from 'three';
import type { BufferGeometry, Matrix4 } from 'three';
import type { CurveLine } from './rig';

const STATIONS = 14;
const SEARCH = { min: 0.05, max: 6, steps: 12 } as const;

const out = (frame: Matrix4): Vector3 => new Vector3(0, 1, 0).transformDirection(frame);
const placeOf = (frame: Matrix4): Vector3 => new Vector3().setFromMatrixPosition(frame);

export function pointOnLine({ from, leave, to, arrive }: CurveLine, s: number): Vector3 {
  const s2 = s * s;
  const s3 = s2 * s;
  return from
    .clone()
    .multiplyScalar(2 * s3 - 3 * s2 + 1)
    .addScaledVector(leave, s3 - 2 * s2 + s)
    .addScaledVector(to, 3 * s2 - 2 * s3)
    .addScaledVector(arrive, s3 - s2);
}

export function lengthOfLine(line: CurveLine): number {
  let total = 0;
  let last = line.from;
  for (let i = 1; i <= STATIONS; i += 1) {
    const next = pointOnLine(line, i / STATIONS);
    total += next.distanceTo(last);
    last = next;
  }
  return total;
}

export function lineBetween(root: Matrix4, end: Matrix4, length: number): CurveLine {
  const from = placeOf(root);
  const to = placeOf(end);
  const [first, last] = [out(root), out(end)];
  const bowed = (reach: number): CurveLine => ({
    from,
    to,
    leave: first.clone().multiplyScalar(reach),
    arrive: last.clone().multiplyScalar(-reach),
  });
  let [low, high]: number[] = [SEARCH.min, SEARCH.max];
  for (let i = 0; i < SEARCH.steps; i += 1) {
    const middle = (low + high) / 2;
    if (lengthOfLine(bowed(middle)) < length) low = middle;
    else high = middle;
  }
  return bowed((low + high) / 2);
}

const STRAIGHT = 1e-3;

export function lineAlong(joints: readonly Vector3[], side?: Vector3): CurveLine {
  const last = joints.length - 1;
  const leave = joints[1].clone().sub(joints[0]).normalize();
  const arrive = joints[last]
    .clone()
    .sub(joints[last - 1])
    .normalize();
  const length = joints.slice(1).reduce((sum, joint, i) => sum + joint.distanceTo(joints[i]), 0);
  const turn = Math.max(leave.angleTo(arrive), STRAIGHT);
  const reach = (4 * Math.tan(turn / 4) * length) / turn;
  return {
    from: joints[0],
    to: joints[last],
    leave: leave.multiplyScalar(reach),
    arrive: arrive.multiplyScalar(reach),
    side,
  };
}

export function movedLine({ from, leave, to, arrive, side }: CurveLine, frame: Matrix4): CurveLine {
  const turned = (way: Vector3) =>
    way.clone().transformDirection(frame).multiplyScalar(way.length());
  return {
    from: from.clone().applyMatrix4(frame),
    to: to.clone().applyMatrix4(frame),
    leave: turned(leave),
    arrive: turned(arrive),
    side: side && turned(side),
  };
}

export function asLine(geometry: BufferGeometry, length: number): BufferGeometry {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) position.setY(i, position.getY(i) / length);
  return geometry;
}
