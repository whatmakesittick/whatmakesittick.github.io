import { Box3, MathUtils, Vector3 } from 'three';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { CUT_RADIUS_M, CYCLE_SECONDS, PORTAL, SHAFT, SHAFT_GROUND_Y, distanceAt } from '../model';

const EYE_M = 2;
const BEARING = 0.1;
const RING_HALF = PORTAL.diameter / 2 + PORTAL.flangeWidth;
const MARGIN = { side: 1.1, low: 1.06, sky: 1.02 } as const;
const SKY_M = 6;
const FLOOR_REACH_M = 9;
const SKY_ASPECT = { none: 1.12, full: 0.94 } as const;
const SEARCH = { near: 12, far: 160, steps: 32 } as const;
const UP = new Vector3(0, 1, 0);
const HEAD_LEAD_M = -distanceAt(CYCLE_SECONDS) / 2;
const HEAD_RIM = 8;

interface Fit {
  readonly horizontal: number;
  readonly low: number;
  readonly high: number;
}

export function skyShare({ horizontal, vertical }: FramingSlopes): number {
  const aspect = horizontal / vertical;
  return MathUtils.clamp((SKY_ASPECT.none - aspect) / (SKY_ASPECT.none - SKY_ASPECT.full), 0, 1);
}

export function lowViewTop(slopes: FramingSlopes): number {
  return MathUtils.lerp(RING_HALF, SHAFT_GROUND_Y + SKY_M, skyShare(slopes));
}

function framedPoints(slopes: FramingSlopes): Vector3[] {
  const side = [-RING_HALF, RING_HALF];
  const floorZ = MathUtils.lerp(PORTAL.flangeProud, FLOOR_REACH_M, skyShare(slopes));
  const head = Array.from({ length: HEAD_RIM }, (_, i) => {
    const angle = (2 * Math.PI * i) / HEAD_RIM;
    return new Vector3(CUT_RADIUS_M * Math.cos(angle), CUT_RADIUS_M * Math.sin(angle), HEAD_LEAD_M);
  });
  return [
    ...side.flatMap((x) => [new Vector3(x, -RING_HALF, 0), new Vector3(x, RING_HALF, 0)]),
    ...head,
    new Vector3(0, SHAFT.floorY, floorZ),
    new Vector3(0, lowViewTop(slopes), 0),
  ];
}

function cameraAt(back: number): Vector3 {
  return new Vector3(back * BEARING, SHAFT.floorY + EYE_M, back);
}

function aimAt(camera: Vector3, points: readonly Vector3[]): Vector3 {
  const angles = points.map((point) => Math.atan2(point.y - camera.y, camera.z - point.z));
  const middle = (Math.max(...angles) + Math.min(...angles)) / 2;
  return new Vector3(0, camera.y + camera.z * Math.tan(middle), 0);
}

function fitOf(camera: Vector3, target: Vector3, points: readonly Vector3[]): Fit {
  const forward = target.clone().sub(camera).normalize();
  const right = new Vector3().crossVectors(forward, UP).normalize();
  const up = new Vector3().crossVectors(right, forward);
  return points.reduce<Fit>(
    (fit, point) => {
      const offset = point.clone().sub(camera);
      const depth = offset.dot(forward);
      const v = offset.dot(up) / depth;
      return {
        horizontal: Math.max(fit.horizontal, Math.abs(offset.dot(right) / depth)),
        low: Math.max(fit.low, -v),
        high: Math.max(fit.high, v),
      };
    },
    { horizontal: 0, low: 0, high: 0 },
  );
}

function fits(fit: Fit, slopes: FramingSlopes): boolean {
  return (
    fit.horizontal * MARGIN.side <= slopes.horizontal &&
    fit.low * MARGIN.low <= slopes.vertical &&
    fit.high * MARGIN.sky <= slopes.vertical
  );
}

export function lowShaftPose(anchorZ: number, slopes: FramingSlopes): CameraPose {
  const points = framedPoints(slopes);
  let near: number = SEARCH.near;
  let far: number = SEARCH.far;
  for (let step = 0; step < SEARCH.steps; step++) {
    const back = (near + far) / 2;
    const camera = cameraAt(back);
    if (fits(fitOf(camera, aimAt(camera, points), points), slopes)) far = back;
    else near = back;
  }
  const camera = cameraAt(far);
  const target = aimAt(camera, points);
  const shift = new Vector3(0, 0, anchorZ);
  return { position: camera.add(shift), target: target.add(shift) };
}

const TOP_DIRECTION = new Vector3(0.12, 0.8, 1).normalize();
const TOP_MARGIN = 1.02;
const RIM_M = 0;

export function topShaftPose(anchorZ: number, slopes: FramingSlopes): CameraPose {
  const box = new Box3(
    new Vector3(-SHAFT.halfWidth - RIM_M, SHAFT.floorY, anchorZ),
    new Vector3(SHAFT.halfWidth + RIM_M, SHAFT_GROUND_Y + RIM_M, anchorZ + HEAD_LEAD_M),
  );
  return frameBox(box, TOP_DIRECTION, slopes, TOP_MARGIN);
}
