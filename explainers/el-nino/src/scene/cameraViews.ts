import { Vector3 } from 'three';
import type { Box3 } from 'three';
import type { CameraDistance } from '@core/scene/camera';
import type { CustomView, Direction } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { CAMERA_VIEW_IDS } from '../ids';
import type { AreaShape, CameraView, RegionId } from '../ids';

export interface Shot {
  direction: Direction;
  margin: number;
}

export interface ViewShots extends Readonly<Record<AreaShape, Shot>> {
  distance: Required<CameraDistance>;
}

export type RegionSource = (id: RegionId, shape: AreaShape) => Box3 | null;

const WIDE_MARGIN = 1;
const TALL_MARGIN = 1.02;

function wide(...direction: Direction): Shot {
  return { direction, margin: WIDE_MARGIN };
}

function tall(...direction: Direction): Shot {
  return { direction, margin: TALL_MARGIN };
}

export const SHOTS: Readonly<Record<CameraView, ViewShots>> = {
  tank: { wide: wide(-0.5, 0.42, 1), tall: tall(-0.8, 0.5, 1), distance: { min: 25, max: 170 } },
  coast: {
    wide: wide(-0.42, 0.3, 1),
    tall: { ...tall(-0.42, 0.34, 1), margin: 1.05 },
    distance: { min: 6, max: 45 },
  },
  crossing: {
    wide: wide(-0.3, 0.2, 1),
    tall: tall(-0.55, 0.25, 1),
    distance: { min: 14, max: 90 },
  },
  sky: { wide: wide(-0.35, 0.16, 1), tall: tall(-0.5, 0.2, 1), distance: { min: 20, max: 120 } },
  storms: { wide: wide(-0.4, 0.2, 1), tall: tall(-0.5, 0.2, 1), distance: { min: 15, max: 100 } },
  watch: { wide: wide(-0.35, 0.2, 1), tall: tall(-0.5, 0.2, 1), distance: { min: 20, max: 115 } },
  west: { wide: wide(0.55, 0.3, 1), tall: tall(0.6, 0.3, 1), distance: { min: 8, max: 55 } },
  sheet: { wide: wide(-0.4, 0.45, 1), tall: tall(-0.8, 0.6, 1), distance: { min: 25, max: 170 } },
};

export function areaShape({ horizontal, vertical }: FramingSlopes): AreaShape {
  return horizontal >= vertical ? 'wide' : 'tall';
}

export function viewPose(
  view: CameraView,
  region: RegionSource,
  slopes: FramingSlopes,
): CameraPose | null {
  const shape = areaShape(slopes);
  const { direction, margin } = SHOTS[view][shape];
  const box = region(view, shape);
  return box && frameBox(box, new Vector3(...direction).normalize(), slopes, margin);
}

export function cameraViews(region: RegionSource): Record<CameraView, CustomView> {
  return Object.fromEntries(
    CAMERA_VIEW_IDS.map((view): [CameraView, CustomView] => [
      view,
      { pose: (slopes) => viewPose(view, region, slopes), distance: SHOTS[view].distance },
    ]),
  ) as Record<CameraView, CustomView>;
}
