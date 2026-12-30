import { Vector3 } from 'three';
import { clamp, toDegrees, toRadians } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';
import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import type {
  AssemblyState,
  CameraView,
  GroundReading,
  GroundView,
  SpaceReading,
  SpaceView,
  SunReading,
  SunView,
} from '../ids';
import { MOON_RADIUS, STANDPOINT, TILT_TOP, atAngle } from '../model';
import { azel, moonOnStage, vectorOf } from './stage';

export interface Ball {
  readonly at: Vector3;
  readonly radius: number;
}

export interface ViewArea {
  readonly slopes: FramingSlopes;
  readonly pixel: number;
  readonly small: boolean;
}

export interface ViewPose extends CameraPose {
  readonly zoom: number;
  readonly near: number;
  readonly far: number;
}

export interface Reach {
  readonly least: number;
  readonly most: number;
}

export type Heading = readonly [azimuthDeg: number, heightDeg: number];

export const FIELD_DEG = 34;

const SMALL_AREA_PX = 400;

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const [across, down] = [width - safe.left - safe.right, height - safe.top - safe.bottom];
  return Math.min(across, down) <= SMALL_AREA_PX;
}

export function areaOf(size: ViewportSize): ViewArea {
  const slope = lensSlope(FIELD_DEG);
  return {
    slopes: framingSlopes(size, slope),
    pixel: (2 * slope) / size.height,
    small: isSmall(size),
  };
}

export const PLANES = {
  space: { near: 0.02, far: 400 },
  ground: { near: 0.3, far: 130_000 },
  sun: { near: 0.05, far: 400 },
} as const;

export const MARGIN = 1.06;

export const HEADINGS = {
  shadow: { small: [-18, 7], wide: [-10, 17] },
  months: { small: [74, 9], wide: [66, 12] },
  globe: { small: [-10, 18], wide: [-10, 18] },
} as const satisfies Partial<Record<SpaceView, Record<'small' | 'wide', Heading>>>;

const LOOSE: Reach = { least: 0.5, most: 2.2 };
const FIXED: Reach = { least: 1, most: 1 };
const PICTURE: Reach = { least: 0.4, most: 2.5 };

export const REACH: Readonly<Record<CameraView, Reach>> = {
  shadow: LOOSE,
  far: LOOSE,
  months: LOOSE,
  probe: LOOSE,
  spot: LOOSE,
  place: LOOSE,
  globe: LOOSE,
  horizon: FIXED,
  floor: FIXED,
  disc: PICTURE,
  edge: PICTURE,
  crown: PICTURE,
};

const UP = new Vector3(0, 1, 0);
const ORIGIN = new Vector3();
const FARTHEST = 360;
const NEAREST = 1.3;
const HALVINGS = 30;
const TURNS = 12;
const ROOM_BEFORE_A_BALL = 1.2;

interface Extent {
  left: number;
  right: number;
  low: number;
  high: number;
}

export function headingVector([azimuthDeg, heightDeg]: Heading): Vector3 {
  const [turn, height] = [toRadians(azimuthDeg), toRadians(heightDeg)];
  return new Vector3(
    Math.sin(turn) * Math.cos(height),
    Math.sin(height),
    Math.cos(turn) * Math.cos(height),
  );
}

function extentOf(balls: readonly Ball[], eye: Vector3, look: Vector3): Extent | null {
  const right = new Vector3().crossVectors(look, UP).normalize();
  const up = new Vector3().crossVectors(right, look);
  const extent = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity };
  for (const { at, radius } of balls) {
    const away = at.clone().sub(eye);
    const depth = away.dot(look);
    if (depth <= radius * ROOM_BEFORE_A_BALL) return null;
    const half = Math.tan(Math.asin(clamp(radius / away.length(), 0, 0.99)));
    const [across, above] = [away.dot(right) / depth, away.dot(up) / depth];
    extent.left = Math.min(extent.left, across - half);
    extent.right = Math.max(extent.right, across + half);
    extent.low = Math.min(extent.low, above - half);
    extent.high = Math.max(extent.high, above + half);
  }
  return extent;
}

function centred(balls: readonly Ball[], eye: Vector3): { look: Vector3; extent: Extent } | null {
  const look = eye.clone().negate().normalize();
  let extent: Extent | null = null;
  for (let count = 0; count < TURNS; count += 1) {
    extent = extentOf(balls, eye, look);
    if (extent === null) return null;
    const right = new Vector3().crossVectors(look, UP).normalize();
    const up = new Vector3().crossVectors(right, look);
    look
      .addScaledVector(right, (extent.left + extent.right) / 2)
      .addScaledVector(up, (extent.low + extent.high) / 2)
      .normalize();
  }
  return extent && { look, extent };
}

export function fitSpheres(
  direction: Vector3,
  balls: readonly Ball[],
  { horizontal, vertical }: FramingSlopes,
  margin: number = MARGIN,
  nearest: number = NEAREST,
): CameraPose {
  const lookFrom = (distance: number) => {
    const eye = direction.clone().multiplyScalar(distance);
    const found = centred(balls, eye);
    if (!found) return null;
    const { left, right, low, high } = found.extent;
    const fits = (right - left) * margin <= 2 * horizontal && (high - low) * margin <= 2 * vertical;
    return fits ? { eye, look: found.look } : null;
  };
  let [near, far] = [nearest, FARTHEST];
  for (let count = 0; count < HALVINGS; count += 1) {
    const middle = Math.sqrt(near * far);
    if (lookFrom(middle)) far = middle;
    else near = middle;
  }
  const best = lookFrom(far) ?? {
    eye: direction.clone().multiplyScalar(far),
    look: direction.clone().negate(),
  };
  const depth = Math.max(-best.eye.dot(best.look), NEAREST / 2);
  return { position: best.eye, target: best.eye.clone().addScaledVector(best.look, depth) };
}

const EARTH_ROOM = { shadow: 1.02, probe: 1.05, globe: 1.04, months: 1.1 } as const;
const MOON_ROOM = MOON_RADIUS * 1.03;
const PATH_TOP = { height: 5.3, along: 6.4, radius: 0.3 } as const;
const PATH_POINTS = 24;
const PROBE_HEADING = { aside: -25, height: 30 } as const;
const ABOVE_THE_SPOT = new Vector3(0, -0.75, 0.15);
const SPOT_DISTANCE = { small: 1.7, wide: 2 } as const;
const PAIR_APART = 0.5;
const SHADOW_MARGIN = 1.03;
const FOLLOWS_THE_MOON = 0.8;
const TOWARDS_THE_SUN = { small: 0.42, wide: 0.28 } as const;
const FAR_ROOM_PX = { top: 48, right: 34, bottom: 12, left: 12 } as const;

function earth(radius: number): Ball {
  return { at: ORIGIN, radius };
}

const PATH_LENS = 3;
const PATH_BALLS: readonly Ball[] = [
  earth(EARTH_ROOM.months),
  { at: new Vector3(0, PATH_TOP.height, PATH_TOP.along), radius: PATH_TOP.radius },
  { at: new Vector3(0, -PATH_TOP.height, PATH_TOP.along), radius: PATH_TOP.radius },
  { at: new Vector3(-PATH_TOP.along, TILT_TOP, 0), radius: 0 },
  { at: new Vector3(PATH_TOP.along, -TILT_TOP, 0), radius: 0 },
  ...Array.from({ length: PATH_POINTS }, (_, step) => ({
    at: headingVector([(step / PATH_POINTS) * 360, 0]).multiplyScalar(PATH_TOP.along),
    radius: 0,
  })),
];

function overTheGround(at: Vector3, distance: number): CameraPose {
  const away = at.clone().add(ABOVE_THE_SPOT).normalize();
  return { position: at.clone().addScaledVector(away, distance), target: at };
}

function besideTheProbe({ spot }: SpaceReading): Vector3 {
  const [x, , z] = spot?.at ?? [0, 0, 1];
  const facing = (Math.atan2(x, z) * 180) / Math.PI;
  return headingVector([facing + PROBE_HEADING.aside, PROBE_HEADING.height]);
}

function besideTheMoon([aside, height]: Heading, reading: SpaceReading): Heading {
  const { x, z } = vectorOf(moonOnStage(reading, 0));
  return [aside + FOLLOWS_THE_MOON * toDegrees(Math.atan2(x, z)), height];
}

function acrossTheStage({ horizontal, vertical }: FramingSlopes, sunwards: number): Vector3 {
  const steepness = (vertical / horizontal) ** 2;
  const across = Math.sqrt((steepness + sunwards ** 2) / (1 + steepness));
  const flat = sunwards / across;
  const aside = -Math.sqrt(1 - across ** 2);
  return new Vector3(aside * flat, Math.sqrt(1 - flat ** 2), sunwards);
}

function fromTheSide(moon: Ball, { slopes, pixel, small }: ViewArea): CameraPose {
  const { top, right, bottom, left } = FAR_ROOM_PX;
  const room: FramingSlopes = {
    horizontal: slopes.horizontal - (pixel * (left + right)) / 2,
    vertical: slopes.vertical - (pixel * (top + bottom)) / 2,
  };
  const direction = acrossTheStage(room, TOWARDS_THE_SUN[small ? 'small' : 'wide']);
  const middle = moon.at.clone().multiplyScalar(0.5);
  const balls = [earth(EARTH_ROOM.shadow), moon].map(({ at, radius }) => ({
    at: at.clone().sub(middle),
    radius,
  }));
  const { position, target } = fitSpheres(direction, balls, room, 1);
  const look = target.clone().sub(position);
  const depth = look.length();
  const aside = look.clone().cross(UP).normalize();
  const above = aside.clone().cross(look).normalize();
  target
    .addScaledVector(aside, (depth * pixel * (right - left)) / 2)
    .addScaledVector(above, (depth * pixel * (top - bottom)) / 2);
  return { position: position.add(middle), target: target.add(middle) };
}

function placeTarget({ pin, spot }: SpaceReading): Vector3 {
  const from = vectorOf(pin?.at ?? spot?.at ?? [0, 0, 1]);
  if (!pin || !spot) return from;
  const other = vectorOf(spot.at);
  return other.distanceTo(from) < PAIR_APART ? from.lerp(other, 0.5) : from;
}

function spacePose(view: SpaceView, reading: SpaceReading, area: ViewArea): CameraPose {
  const { slopes, small } = area;
  const size = small ? 'small' : 'wide';
  const fit = (heading: Heading, balls: readonly Ball[], nearest?: number) =>
    fitSpheres(headingVector(heading), balls, slopes, MARGIN, nearest);
  const moon = (shareTrue: number): Ball => ({
    at: vectorOf(moonOnStage(reading, shareTrue)),
    radius: MOON_ROOM,
  });
  switch (view) {
    case 'shadow':
      return fitSpheres(
        headingVector(besideTheMoon(HEADINGS.shadow[size], reading)),
        [earth(EARTH_ROOM.shadow), moon(0)],
        slopes,
        SHADOW_MARGIN,
      );
    case 'far':
      return fromTheSide(moon(1), area);
    case 'months':
      return fitSpheres(headingVector(HEADINGS.months[size]), PATH_BALLS, {
        horizontal: slopes.horizontal / PATH_LENS,
        vertical: slopes.vertical / PATH_LENS,
      });
    case 'probe':
      return fitSpheres(besideTheProbe(reading), [earth(EARTH_ROOM.probe)], slopes);
    case 'globe':
      return fit(HEADINGS.globe[size], [earth(EARTH_ROOM.globe)]);
    case 'spot':
      return overTheGround(vectorOf(reading.spot?.at ?? [0, 0, 1]), SPOT_DISTANCE[size]);
    case 'place':
      return overTheGround(placeTarget(reading), SPOT_DISTANCE[size]);
  }
}

export const HORIZON = {
  lookAzimuthDeg: { small: 99, wide: 104 },
  bottomDeg: -7,
  topDeg: 46,
  aboveTheSunDeg: 8,
} as const;

export const FLOOR = { azimuthDeg: 275, awayM: 2.4, fieldDeg: 22 } as const;

function groundPose(view: GroundView, { look }: GroundReading, area: ViewArea): ViewPose {
  const { slopes, small } = area;
  const position = new Vector3(0, STANDPOINT.eyeM, 0);
  if (view === 'floor') {
    const target = azel(FLOOR.azimuthDeg, 0).multiplyScalar(FLOOR.awayM);
    target.y = STANDPOINT.eyeM - STANDPOINT.terraceEyeM;
    const short = Math.min(slopes.horizontal, slopes.vertical);
    const zoom = short / Math.tan(toRadians(FLOOR.fieldDeg / 2));
    return { position, target, zoom, ...PLANES.ground };
  }
  const top = Math.max(HORIZON.topDeg, look.altitudeDeg + HORIZON.aboveTheSunDeg);
  const middle = (top + HORIZON.bottomDeg) / 2;
  const half = (top - HORIZON.bottomDeg) / 2;
  const facing = azel(HORIZON.lookAzimuthDeg[small ? 'small' : 'wide'], middle);
  return {
    position,
    target: position.clone().add(facing),
    zoom: slopes.vertical / Math.tan(toRadians(half)),
    ...PLANES.ground,
  };
}

export const PICTURE_HALF: Readonly<Record<SunView, number>> = {
  disc: 1.5,
  edge: 0.24,
  crown: 2.4,
};

const EDGE_CENTRE = 0.93;
const CROWN_ASIDE = 0.35;

function sunPose(
  view: SunView,
  { contacts }: SunReading,
  unit: number,
  { slopes, small }: ViewArea,
): CameraPose {
  const contact = unit < 50 ? contacts?.second : contacts?.third;
  const [right, up] = view === 'edge' && contact !== undefined ? atAngle(contact) : [0, 0];
  const target = new Vector3(right, up, 0).multiplyScalar(EDGE_CENTRE);
  if (small && view === 'crown') target.x -= CROWN_ASIDE;
  const distance = PICTURE_HALF[view] / Math.min(slopes.horizontal, slopes.vertical);
  return { position: target.clone().setZ(distance), target };
}

export function poseOf(state: AssemblyState, area: ViewArea): ViewPose {
  const { view, space, ground, sun, unit } = state;
  if (ground) return groundPose(view as GroundView, ground, area);
  if (sun) return { ...sunPose(view as SunView, sun, unit, area), zoom: 1, ...PLANES.sun };
  if (space) {
    const zoom = view === 'months' ? PATH_LENS : 1;
    return { ...spacePose(view as SpaceView, space, area), zoom, ...PLANES.space };
  }
  throw new Error(`No reading for the view ${view}`);
}
