import { Box3, Vector3 } from 'three';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { AreaShape, CameraView, Direction, PoseReading } from '../ids';
import {
  EARTH_RADIUS_KM,
  FLIGHT,
  MOMENTS,
  MOON_RADIUS_KM,
  MOON_VIEW,
  REGIONS,
  WINGS,
  secondsAt,
  shapeOf,
  skyAt,
} from '../model';
import { axisPoint, viewDirection } from './pose';

export interface ViewArea {
  readonly slopes: FramingSlopes;
  readonly small: boolean;
}

export interface ViewShot {
  readonly margin: number;
  readonly reach: Readonly<Record<'least' | 'most', number>>;
}

const LOOSE = { least: 0.5, most: 2.2 } as const;
const CLOSE = { least: 0.7, most: 1.8 } as const;
const MARGIN = 1.03;
const PATH_MARGIN = 1.08;
const PAD_MARGIN = 0.87;
const ROOM_PER_METRE_OF_LIFT = 0.014;

const UP = new Vector3(0, 1, 0);

const SHOT: ViewShot = { margin: MARGIN, reach: LOOSE };
const CLOSE_SHOT: ViewShot = { margin: MARGIN, reach: CLOSE };

export const SHOTS: Readonly<Record<CameraView, ViewShot>> = {
  pad: { margin: PAD_MARGIN, reach: LOOSE },
  climb: SHOT,
  upper: SHOT,
  orbit: SHOT,
  moon: SHOT,
  capsule: SHOT,
  chutes: SHOT,
  sea: SHOT,
  whole: SHOT,
  standing: SHOT,
  booster: SHOT,
  core: SHOT,
  engines: CLOSE_SHOT,
  fitting: CLOSE_SHOT,
  path: { margin: PATH_MARGIN, reach: LOOSE },
};

const HALF_ORION = (MARGIN * WINGS.tipToTip) / 2;
const MOST_ASIDE = 0.5;
const SKY_MARGIN = 0.012;
const EARTH_IN_SIGHT_FROM = 70.4;

interface Disc {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

function discOf([x, y, z]: Direction, kilometres: number, radiusKm: number): Disc {
  return { x: -x / z, y: -y / z, radius: Math.tan(Math.asin(radiusKm / kilometres)) };
}

function moonAtClosest(): Disc {
  const { moon, moonKm } = skyAt(MOMENTS.closest, FLIGHT);
  return discOf(moon, moonKm, MOON_RADIUS_KM);
}

function earthBeforeItSets(): Disc {
  const { earth, radiusKm } = skyAt(secondsAt(EARTH_IN_SIGHT_FROM, FLIGHT), FLIGHT);
  return discOf(earth, radiusKm, EARTH_RADIUS_KM);
}

const MOON_SEEN = moonAtClosest();
const EARTH_SEEN = earthBeforeItSets();

export function areaShape({ horizontal, vertical }: FramingSlopes): AreaShape {
  return shapeOf(horizontal, vertical);
}

function lookAtTheMoon({ horizontal, vertical }: FramingSlopes): Vector3 {
  const { x, y, radius } = MOON_SEEN;
  const wholeMoon = Math.min(0, x - radius - SKY_MARGIN + horizontal);
  const earthToo = EARTH_SEEN.x + EARTH_SEEN.radius + SKY_MARGIN - horizontal;
  const top = Math.max(0, y + radius + SKY_MARGIN - vertical);
  return new Vector3(Math.max(wholeMoon, earthToo), Math.min(top, y), -1).normalize();
}

export function moonPose(slopes: FramingSlopes): CameraPose {
  const { horizontal, vertical } = slopes;
  const [right, up] = MOON_VIEW.target;
  const across = Math.min(right / MOON_VIEW.distance, MOST_ASIDE * horizontal);
  const above = Math.min(up / MOON_VIEW.distance, MOST_ASIDE * vertical);
  const distance = Math.max(
    MOON_VIEW.distance,
    HALF_ORION / (horizontal - across),
    HALF_ORION / (vertical - above),
  );
  const look = lookAtTheMoon(slopes);
  const rightward = new Vector3().crossVectors(look, UP).normalize();
  const upward = new Vector3().crossVectors(rightward, look);
  const target = rightward
    .multiplyScalar(across * distance)
    .addScaledVector(upward, above * distance);
  return { target, position: target.clone().addScaledVector(look, -distance) };
}

const CAPSULE_ALONE = regionFromSpec({ x: [-3, 7.2], y: [-3.7, 3.7], z: [-2.2, 2.2] });

const BESIDE_AXIS = [-1, 1] as const;
const BREADTH: Readonly<Partial<Record<CameraView, number>>> = { booster: 9, core: 9, whole: 9 };
const ROOM_FOR_LABELS: Readonly<Partial<Record<CameraView, number>>> = {
  booster: -3,
  capsule: 2.4,
};

export function closeBox(view: CameraView, pose: PoseReading, box: Box3): Box3 {
  const { axis, box: plan } = REGIONS[view];
  const breadth = BREADTH[view];
  if (axis === undefined || breadth === undefined) return box;
  const corners = plan.y.flatMap((along) =>
    BESIDE_AXIS.flatMap((side) =>
      BESIDE_AXIS.map(
        (front) => new Vector3(...axisPoint(pose, axis + along, side * breadth, front * breadth)),
      ),
    ),
  );
  return new Box3().setFromPoints(corners);
}

function marginOf(view: CameraView, { lift }: PoseReading): number {
  const { margin } = SHOTS[view];
  if (view !== 'pad') return margin;
  return Math.min(MARGIN, margin + lift * ROOM_PER_METRE_OF_LIFT);
}

export function viewPose(
  view: CameraView,
  pose: PoseReading,
  box: Box3,
  { slopes, small }: ViewArea,
): CameraPose {
  if (view === 'moon') return moonPose(slopes);
  const direction = new Vector3(...viewDirection(view, areaShape(slopes), pose));
  const aside = new Vector3(ROOM_FOR_LABELS[view] ?? 0, 0, 0);
  const subject =
    small && view === 'capsule'
      ? CAPSULE_ALONE
      : closeBox(view, pose, box).clone().translate(aside);
  return frameBox(subject, direction, slopes, marginOf(view, pose));
}
