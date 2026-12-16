import { Vector3 } from 'three';
import type { CameraDistance } from '@core/scene/camera';
import type { CustomView } from '@core/scene/cameraViews';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import type { AnchorId, CameraView, Point } from '../ids';
import { directionOf } from '../theme';
import { CHASE_SPAN_M, VIEW_ANGLES } from './pose';

export interface FollowSpec {
  anchor: AnchorId;
  spans: number;
  aimDown: number;
  distance: Required<CameraDistance>;
}

export type AnchorPoint = (id: AnchorId) => Point | null;

export const FOLLOW_VIEWS: Readonly<Record<CameraView, FollowSpec>> = {
  boardWide: { anchor: 'board', spans: 1.8, aimDown: 0, distance: { min: 4, max: 60 } },
  liftLow: { anchor: 'board', spans: 2.2, aimDown: 0.6, distance: { min: 4, max: 40 } },
  motorClose: {
    anchor: 'sideMotorsToe',
    spans: 1.5,
    aimDown: -0.45,
    distance: { min: 2, max: 20 },
  },
  gorgeChase: { anchor: 'board', spans: 2.2, aimDown: 0, distance: { min: 8, max: 200 } },
  discsAbove: { anchor: 'board', spans: 2.4, aimDown: 0, distance: { min: 4, max: 40 } },
  failureClose: { anchor: 'stoppedMotor', spans: 1.7, aimDown: 0, distance: { min: 3, max: 30 } },
};

export function fitDistance(size: number, slopes: FramingSlopes): number {
  return size / (2 * Math.min(slopes.horizontal, slopes.vertical));
}

export function followPose(
  view: CameraView,
  anchor: AnchorPoint,
  slopes: FramingSlopes,
): CameraPose | null {
  const spec = FOLLOW_VIEWS[view];
  const point = anchor(spec.anchor);
  if (!point) return null;
  const target = new Vector3(point[0], point[1] - spec.aimDown, point[2]);
  const distance = fitDistance(spec.spans * CHASE_SPAN_M, slopes);
  const offset = new Vector3(...directionOf(VIEW_ANGLES[view])).multiplyScalar(distance);
  return { position: target.clone().add(offset), target };
}

function followView(view: CameraView, anchor: AnchorPoint): CustomView {
  return {
    pose: (slopes) => followPose(view, anchor, slopes),
    follow: 'position',
    distance: FOLLOW_VIEWS[view].distance,
  };
}

export function cameraViews(anchor: AnchorPoint): Record<CameraView, CustomView> {
  return {
    boardWide: followView('boardWide', anchor),
    liftLow: followView('liftLow', anchor),
    motorClose: followView('motorClose', anchor),
    gorgeChase: followView('gorgeChase', anchor),
    discsAbove: followView('discsAbove', anchor),
    failureClose: followView('failureClose', anchor),
  };
}
