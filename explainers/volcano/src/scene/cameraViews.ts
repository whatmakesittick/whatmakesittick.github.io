import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { AreaShape, AssemblyState, CameraView } from '../ids';
import { shapeOf, viewDirection } from '../model';

export interface ViewShot {
  readonly margin: number;
  readonly reach: Readonly<Record<'least' | 'most', number>>;
}

const MARGIN = 1.03;
const LOOSE = { least: 0.4, most: 2.2 } as const;
const CLOSE = { least: 0.6, most: 2.5 } as const;
const FAR = { least: 0.15, most: 1.6 } as const;

const SHOT: ViewShot = { margin: MARGIN, reach: LOOSE };
const CLOSE_SHOT: ViewShot = { margin: MARGIN, reach: CLOSE };
const FAR_SHOT: ViewShot = { margin: MARGIN, reach: FAR };

export const SHOTS: Readonly<Record<CameraView, ViewShot>> = {
  depths: SHOT,
  upper: SHOT,
  pipe: CLOSE_SHOT,
  throat: SHOT,
  fountain: SHOT,
  vents: CLOSE_SHOT,
  crater: SHOT,
  downwindSw: SHOT,
  downwindNe: SHOT,
  helens: FAR_SHOT,
  pinatubo: FAR_SHOT,
};

const TITLE = {
  box: { x: [-1.5, 1.8], y: [-1.9, 3.3], z: [-1.6, 0] },
  direction: [0.62, 0.1, 1],
} as const;

export function areaShape({ horizontal, vertical }: FramingSlopes): AreaShape {
  return shapeOf(horizontal, vertical);
}

export function titlePose(slopes: FramingSlopes): CameraPose {
  const direction = new Vector3(...TITLE.direction).normalize();
  return frameBox(regionFromSpec(TITLE.box), direction, slopes, MARGIN);
}

export function viewPose(
  { view, look }: Pick<AssemblyState, 'view' | 'look'>,
  box: Box3,
  slopes: FramingSlopes,
): CameraPose {
  const direction = new Vector3(...viewDirection(view, look)).normalize();
  return frameBox(box, direction, slopes, SHOTS[view].margin);
}
