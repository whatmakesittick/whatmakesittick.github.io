import { Vector3 } from 'three';
import type { CameraDistance } from '@core/scene/camera';
import type { CustomView, ViewSpec } from '@core/scene/cameraViews';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import type { AnchorId, CameraView, ChaseTarget, Point, RegionId } from '../ids';
import { VIEW_ANGLES, viewDirection } from './pose';

export interface FollowSpec {
  anchor: AnchorId;
  spans: number;
  aimDown: number;
  distance: Required<CameraDistance>;
}

export interface FollowSources {
  chase(): ChaseTarget | null;
  anchor(id: AnchorId): Point | null;
}

const CENTRE_ANCHOR: AnchorId = 'board';

export const FOLLOW_VIEWS: Readonly<Record<CameraView, FollowSpec>> = {
  boardWide: { anchor: CENTRE_ANCHOR, spans: 1.8, aimDown: 0, distance: { min: 4, max: 60 } },
  liftLow: { anchor: CENTRE_ANCHOR, spans: 2.2, aimDown: 0.6, distance: { min: 4, max: 40 } },
  motorClose: {
    anchor: 'sideMotorsToe',
    spans: 1.5,
    aimDown: -0.45,
    distance: { min: 2, max: 20 },
  },
  gorgeChase: { anchor: CENTRE_ANCHOR, spans: 2.2, aimDown: 0, distance: { min: 8, max: 200 } },
  discsAbove: { anchor: CENTRE_ANCHOR, spans: 2.4, aimDown: 0, distance: { min: 4, max: 40 } },
  failureClose: { anchor: 'stoppedMotor', spans: 1.7, aimDown: 0, distance: { min: 3, max: 30 } },
};

export function fitDistance(size: number, slopes: FramingSlopes): number {
  return size / (2 * Math.min(slopes.horizontal, slopes.vertical));
}

function aimOf(spec: FollowSpec, chase: ChaseTarget, sources: FollowSources): Vector3 {
  const anchored = spec.anchor === CENTRE_ANCHOR ? null : sources.anchor(spec.anchor);
  const [x, y, z] = anchored ?? chase.position;
  return new Vector3(x, y - spec.aimDown, z);
}

export function followPose(
  view: CameraView,
  chase: ChaseTarget,
  sources: FollowSources,
  slopes: FramingSlopes,
): CameraPose {
  const spec = FOLLOW_VIEWS[view];
  const target = aimOf(spec, chase, sources);
  const distance = fitDistance(spec.spans * chase.span, slopes);
  const offset = new Vector3(...viewDirection(VIEW_ANGLES[view])).multiplyScalar(distance);
  return { position: target.clone().add(offset), target };
}

function followView(view: CameraView, sources: FollowSources): CustomView {
  return {
    pose: (slopes) => {
      const chase = sources.chase();
      return chase ? followPose(view, chase, sources, slopes) : null;
    },
    follow: 'position',
    distance: FOLLOW_VIEWS[view].distance,
  };
}

export function cameraViews(sources: FollowSources): Record<CameraView, ViewSpec<RegionId>> {
  return {
    boardWide: followView('boardWide', sources),
    liftLow: followView('liftLow', sources),
    motorClose: followView('motorClose', sources),
    gorgeChase: followView('gorgeChase', sources),
    discsAbove: followView('discsAbove', sources),
    failureClose: followView('failureClose', sources),
  };
}
