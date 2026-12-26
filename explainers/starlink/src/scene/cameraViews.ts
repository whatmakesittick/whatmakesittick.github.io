import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { smoothstep } from '@core/math';
import type { CameraDistance } from '@core/scene/camera';
import type { CustomView, Direction } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { CAMERA_VIEW_IDS } from '../ids';
import type { AreaShape, CameraView, RegionId } from '../ids';
import { positionOf } from '../model/coverage';

export interface ViewShot {
  wide: Direction;
  tall: Direction;
  margin: number;
  flatness?: number;
  distance: Required<CameraDistance>;
  maxPolarAngle: number;
}

export type RegionSource = (id: RegionId, shape: AreaShape) => Box3 | null;

const MARGIN = 1.02;
const ANYWHERE = Math.PI;
const ABOVE_THE_SEA = 0.48 * Math.PI;
const A_LITTLE_FROM_BELOW = 0.62 * Math.PI;
const LABEL_ROOM = { share: 0.18, from: 15, full: 80 } as const;

function anyShape(...direction: Direction): Pick<ViewShot, 'wide' | 'tall'> {
  return { wide: direction, tall: direction };
}

export const SHOTS: Readonly<Record<CameraView, ViewShot>> = {
  deck: {
    ...anyShape(0.72, 0.27, 0.7),
    margin: 1,
    distance: { min: 7, max: 30 },
    maxPolarAngle: ABOVE_THE_SEA,
  },
  ladder: {
    ...anyShape(0.18, 0.2, 1),
    margin: MARGIN,
    distance: { min: 12, max: 2200 },
    maxPolarAngle: A_LITTLE_FROM_BELOW,
  },
  sky: {
    wide: [0.1, 0.3, 1],
    tall: [0.1, 0.42, 1],
    margin: MARGIN,
    distance: { min: 12, max: 130 },
    maxPolarAngle: A_LITTLE_FROM_BELOW,
  },
  route: {
    wide: [0.38, 0.8, 1],
    tall: [0.42, 1, 1],
    margin: MARGIN,
    flatness: 1.6,
    distance: { min: 16, max: 220 },
    maxPolarAngle: ANYWHERE,
  },
  near: {
    ...anyShape(0.12, 0.55, 1),
    margin: MARGIN,
    distance: { min: 8, max: 90 },
    maxPolarAngle: ANYWHERE,
  },
  atlantic: {
    wide: [0.05, 0.7, 1],
    tall: [0.12, 1.1, 1],
    margin: MARGIN,
    distance: { min: 35, max: 350 },
    maxPolarAngle: ANYWHERE,
  },
  globe: {
    ...anyShape(0, 0.94, 0.342),
    margin: 0.82,
    distance: { min: 110, max: 700 },
    maxPolarAngle: ANYWHERE,
  },
  stack: {
    ...anyShape(0.5, 0.22, 1),
    margin: MARGIN,
    distance: { min: 1.5, max: 9 },
    maxPolarAngle: A_LITTLE_FROM_BELOW,
  },
  column: {
    ...anyShape(-0.35, 0.1, 1),
    margin: MARGIN,
    distance: { min: 4, max: 40 },
    maxPolarAngle: A_LITTLE_FROM_BELOW,
  },
  craft: {
    ...anyShape(0.5, 0.22, 1),
    margin: MARGIN,
    distance: { min: 1.8, max: 14 },
    maxPolarAngle: A_LITTLE_FROM_BELOW,
  },
};

export function areaShape({ horizontal, vertical }: FramingSlopes): AreaShape {
  return horizontal >= vertical ? 'wide' : 'tall';
}

export function withLabelRoom(box: Box3, heightKm: number): Box3 {
  const { share, from, full } = LABEL_ROOM;
  const { min, max } = box;
  max.y += share * smoothstep(positionOf(heightKm), from, full) * (max.y - min.y);
  return box;
}

export function viewPose(
  view: CameraView,
  region: RegionSource,
  slopes: FramingSlopes,
): CameraPose | null {
  const shape = areaShape(slopes);
  const { [shape]: direction, margin, flatness = 1 } = SHOTS[view];
  const box = region(view, shape);
  if (!box) return null;
  const room = { ...slopes, vertical: slopes.vertical * flatness };
  return frameBox(box, new Vector3(...direction).normalize(), room, margin);
}

export function cameraViews(region: RegionSource): Record<CameraView, CustomView> {
  return Object.fromEntries(
    CAMERA_VIEW_IDS.map((view): [CameraView, CustomView] => [
      view,
      { pose: (slopes) => viewPose(view, region, slopes), distance: SHOTS[view].distance },
    ]),
  ) as Record<CameraView, CustomView>;
}
