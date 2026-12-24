import { Quaternion, Vector3 } from 'three';
import { clamp, lerp } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';

export type CameraPath = (share: number) => CameraPose;

interface Reach {
  readonly turned: number;
  readonly distance: number;
}

type ReachPath = (share: number) => Reach;

const FAR_LOOK = Math.SQRT2;
const FAR_LOOK_2 = FAR_LOOK ** 2;
const LEAST_PAN = 1e-3;
const EVEN_TURN = 0.75;
const LIFT_PER_HALF_TURN = 0.5;
const UP = new Vector3(0, 1, 0);

function straightReach(from: number, to: number): ReachPath {
  return (share) => ({ turned: share, distance: from * (to / from) ** share });
}

function bend(from: number, to: number, pan: number, sign: 1 | -1): number {
  const here = sign === 1 ? from : to;
  const lean =
    (to ** 2 - from ** 2 + sign * (FAR_LOOK_2 * pan) ** 2) / (2 * here * FAR_LOOK_2 * pan);
  return -Math.asinh(lean);
}

export function panAndZoom(from: number, to: number, pan: number): ReachPath {
  if (pan < LEAST_PAN) return straightReach(from, to);
  const start = bend(from, to, pan, 1);
  const end = bend(from, to, pan, -1);
  const scale = from / (FAR_LOOK_2 * pan);
  return (share) => {
    const along = lerp(start, end, share);
    return {
      turned: scale * (Math.cosh(start) * Math.tanh(along) - Math.sinh(start)),
      distance: (from * Math.cosh(start)) / Math.cosh(along),
    };
  };
}

function direction({ position, target }: CameraPose): Vector3 {
  return position.clone().sub(target).normalize();
}

function headingAndHeight(way: Vector3): readonly [heading: number, height: number] {
  return [Math.atan2(way.x, way.z), Math.asin(clamp(way.y, -1, 1))];
}

function shortestTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function turnedWay(from: Vector3, to: Vector3): (share: number) => Vector3 {
  const [heading, height] = headingAndHeight(from);
  const [toHeading, toHeight] = headingAndHeight(to);
  const turn = shortestTurn(heading, toHeading);
  const roomAbove = Math.PI / 2 - Math.max(height, toHeight);
  const lift = Math.min((LIFT_PER_HALF_TURN * Math.abs(turn)) / Math.PI, roomAbove / 2);
  const spin = new Quaternion();
  return (share) => {
    const level = lerp(height, toHeight, share) + lift * Math.sin(Math.PI * share);
    const way = new Vector3(0, Math.sin(level), Math.cos(level));
    return way.applyQuaternion(spin.setFromAxisAngle(UP, heading + turn * share));
  };
}

export function glidePath(from: CameraPose, to: CameraPose): CameraPath {
  const pan = from.target.distanceTo(to.target);
  const reach = panAndZoom(
    from.position.distanceTo(from.target),
    to.position.distanceTo(to.target),
    pan,
  );
  const wayAt = turnedWay(direction(from), direction(to));
  return (share) => {
    const { turned, distance } = reach(share);
    const target = from.target.clone().lerp(to.target, turned);
    return {
      target,
      position: target.clone().addScaledVector(wayAt(lerp(turned, share, EVEN_TURN)), distance),
    };
  };
}
