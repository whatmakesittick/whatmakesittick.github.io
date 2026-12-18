import { MathUtils, Vector3 } from 'three';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { CUT_RADIUS_M, RING, SHIELD, TAIL_SEAL } from '../model';

const TAIL_END = SHIELD.sections.tail[1];
const RING_INNER = RING.inner / 2;
const BEARING = MathUtils.degToRad(12);
const ELEVATION = MathUtils.degToRad(-8);
const SPAN = { front: TAIL_SEAL.z[0] + 0.06, back: TAIL_END - 0.45 } as const;
const MARGIN = 1.03;
const INSIDE_SHARE = 0.07;
const SEARCH = { near: 1, far: 30, steps: 30 } as const;
const UP = new Vector3(0, 1, 0);

export const TAIL_DIRECTION: readonly [number, number, number] = [
  Math.cos(ELEVATION) * Math.cos(BEARING),
  Math.sin(ELEVATION),
  Math.cos(ELEVATION) * Math.sin(BEARING),
];

interface Basis {
  forward: Vector3;
  right: Vector3;
  up: Vector3;
}

function basis(): Basis {
  const forward = new Vector3(...TAIL_DIRECTION).negate();
  const right = new Vector3().crossVectors(forward, UP).normalize();
  return { forward, right, up: new Vector3().crossVectors(right, forward) };
}

function project(point: Vector3, camera: Vector3, { forward, right, up }: Basis) {
  const offset = point.clone().sub(camera);
  const depth = offset.dot(forward);
  return { x: offset.dot(right) / depth, y: offset.dot(up) / depth };
}

export function tailPose(slopes: FramingSlopes): CameraPose {
  const frame = basis();
  const middle = new Vector3(0, (RING_INNER + CUT_RADIUS_M) / 2, (SPAN.front + SPAN.back) / 2);
  const ends = [SPAN.front, SPAN.back].flatMap((z) =>
    [RING_INNER, CUT_RADIUS_M].map((y) => new Vector3(0, y, z)),
  );
  const direction = new Vector3(...TAIL_DIRECTION);
  let near: number = SEARCH.near;
  let far: number = SEARCH.far;
  for (let step = 0; step < SEARCH.steps; step++) {
    const distance = (near + far) / 2;
    const camera = middle.clone().addScaledVector(direction, distance);
    const wide = ends.some(
      (point) => Math.abs(project(point, camera, frame).x) * MARGIN > slopes.horizontal,
    );
    if (wide) near = distance;
    else far = distance;
  }
  const camera = middle.clone().addScaledVector(direction, far);
  const floor = new Vector3(0, RING_INNER, middle.z);
  const wanted = -slopes.vertical * (1 - 2 * INSIDE_SHARE);
  const seen = floor.clone().sub(camera);
  const lift =
    (wanted * seen.dot(frame.forward) - seen.dot(frame.up)) /
    (wanted * frame.forward.y - frame.up.y);
  const shift = new Vector3(0, lift, 0);
  return { position: camera.add(shift), target: middle.add(shift) };
}
