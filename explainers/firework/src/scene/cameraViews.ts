import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { clamp } from '@core/math';
import type { CameraDistance } from '@core/scene/camera';
import type { CustomView, Direction } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import { CAMERA_VIEW_IDS } from '../ids';
import type { AreaShape, CameraView, RegionId } from '../ids';
import { JETTY, WATER } from '../model/geometry';
import { areaShape } from '../model/shots';

export interface Shot {
  region: RegionId;
  direction: Direction;
  margin: number;
}

export type RegionSource = (id: RegionId) => Box3;

type Shots = Readonly<Record<CameraView, Shot>>;

export const MAX_POLAR_ANGLE = 0.62 * Math.PI;

const LEAST_HEIGHT_UNDER_GAUGE_PX = 710;
const CLEARANCE = 1;
const CLEARANCE_SHARE = 0.05;

const LEVEL: Direction = [0, 0, 1];
const UP_AT_THE_PAIR: Direction = [0, -0.3, 1];
const STRAIGHT_BELOW_THE_BURST: Direction = [0.17, -0.24, 1];

const TALL: Shots = {
  bench: { region: 'stand', direction: [0.42, 0.16, 0.89], margin: 1 },
  tube: { region: 'tubeFrame', direction: [0.25, 0.08, 0.96], margin: 1 },
  ride: { region: 'rideFrame', direction: [0.35, 0.08, 0.93], margin: 1 },
  shore: { region: 'path', direction: LEVEL, margin: 1 },
  sky: { region: 'burst', direction: [0.1, -0.165, 0.98], margin: 0.96 },
  skyWide: { region: 'wideBurst', direction: [0.1, -0.12, 0.99], margin: 1 },
  pair: { region: 'pairFrame', direction: UP_AT_THE_PAIR, margin: 1 },
  starPair: { region: 'starFrame', direction: UP_AT_THE_PAIR, margin: 1 },
  finale: { region: 'finaleFrame', direction: LEVEL, margin: 1 },
};

const WIDE: Shots = {
  ...TALL,
  pair: { ...TALL.pair, direction: STRAIGHT_BELOW_THE_BURST },
  starPair: { ...TALL.starPair, margin: 1.07 },
};

export const SHOTS: Readonly<Record<AreaShape, Shots>> = { tall: TALL, wide: WIDE };

const SKY_LIMITS: CameraDistance = { min: 120, max: 1300 };

const LIMITS: Readonly<Record<CameraView, CameraDistance>> = {
  bench: { min: 180, max: 900 },
  tube: { min: 300, max: 1600 },
  ride: { min: 0.25, max: 1.2 },
  shore: SKY_LIMITS,
  sky: SKY_LIMITS,
  skyWide: SKY_LIMITS,
  pair: SKY_LIMITS,
  starPair: SKY_LIMITS,
  finale: { ...SKY_LIMITS, max: 1450 },
};

const WITH_THE_SHELL: readonly CameraView[] = ['tube', 'ride'];

const EYE_HEIGHT: Partial<Record<CameraView, number>> = { shore: JETTY.eyeHeight, finale: 40 };

function fromHeight({ position, target }: CameraPose, height = position.y): CameraPose {
  return { position: position.clone().setY(height), target };
}

export function viewPose(
  view: CameraView,
  region: RegionSource,
  slopes: FramingSlopes,
): CameraPose {
  const shot = SHOTS[areaShape(slopes)][view];
  const direction = new Vector3(...shot.direction).normalize();
  const pose = frameBox(region(shot.region), direction, slopes, shot.margin);
  return fromHeight(pose, EYE_HEIGHT[view]);
}

export function cameraViews(region: RegionSource): Record<CameraView, CustomView> {
  return Object.fromEntries(
    CAMERA_VIEW_IDS.map((view): [CameraView, CustomView] => [
      view,
      {
        pose: (slopes) => viewPose(view, region, slopes),
        distance: LIMITS[view],
        follow: WITH_THE_SHELL.includes(view) ? 'position' : undefined,
      },
    ]),
  ) as Record<CameraView, CustomView>;
}

export function finaleShare({ width, height, safe }: ViewportSize): number {
  const goesUnderGauge = height - safe.bottom >= LEAST_HEIGHT_UNDER_GAUGE_PX;
  return goesUnderGauge ? 1 - safe.right / Math.max(width - safe.left, 1) : 1;
}

export function polarLimit(targetHeight: number, distance: number): number {
  const clearance = Math.min(CLEARANCE, distance * CLEARANCE_SHARE);
  const lowest = (WATER.level + clearance - targetHeight) / Math.max(distance, Number.EPSILON);
  return Math.min(MAX_POLAR_ANGLE, Math.acos(clamp(lowest, -1, 1)));
}
