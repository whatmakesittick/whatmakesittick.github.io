import type { CameraDistance, FollowMode } from '@core/scene/camera';
import type { Direction, FramedView } from '@core/scene/cameraViews';
import type { AnchorId, CameraView, RegionId } from '../ids';

export interface AirTaxiView extends FramedView<RegionId> {
  anchor: AnchorId;
  direction: Direction;
  distance: Required<CameraDistance>;
}

const FOLLOW: FollowMode = 'position';

export const CAMERA_VIEWS: Readonly<Record<CameraView, AirTaxiView>> = {
  padLow: {
    anchor: 'aircraft',
    region: 'aircraft',
    direction: [-0.8, 0.15, 0.58],
    margin: 1.25,
    distance: { min: 6, max: 400 },
    follow: FOLLOW,
  },
  tiltSide: {
    anchor: 'aircraft',
    region: 'aircraft',
    direction: [0.12, 0.06, 1],
    margin: 1.15,
    distance: { min: 6, max: 400 },
    follow: FOLLOW,
  },
  linkageClose: {
    anchor: 'rightLinkage',
    region: 'linkage',
    direction: [0.55, 0.25, 0.8],
    margin: 1.3,
    distance: { min: 2.5, max: 60 },
    follow: FOLLOW,
  },
  podClose: {
    anchor: 'rightTipPod',
    region: 'tipPod',
    direction: [0.75, 0.1, 0.66],
    margin: 1.15,
    distance: { min: 3, max: 80 },
    follow: FOLLOW,
  },
  handoverSide: {
    anchor: 'aircraft',
    region: 'forceColumn',
    direction: [0, 0.04, 1],
    margin: 1.1,
    distance: { min: 8, max: 400 },
    follow: FOLLOW,
  },
  wingChase: {
    anchor: 'aircraft',
    region: 'aircraft',
    direction: [-0.62, 0.32, 0.72],
    margin: 1.25,
    distance: { min: 8, max: 800 },
    follow: FOLLOW,
  },
  approachSide: {
    anchor: 'aircraft',
    region: 'aircraft',
    direction: [-0.55, 0.14, -0.82],
    margin: 1.25,
    distance: { min: 8, max: 600 },
    follow: FOLLOW,
  },
  failureTop: {
    anchor: 'aircraft',
    region: 'aircraft',
    direction: [0.45, 0.8, 0.4],
    margin: 1.15,
    distance: { min: 8, max: 300 },
    follow: FOLLOW,
  },
};
