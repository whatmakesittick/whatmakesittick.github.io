import { Vector3 } from 'three';
import { toRadians } from '@core/math';
import type { CameraDistance, FollowMode } from '@core/scene/camera';
import type { CustomView, FramedView, ViewSpec } from '@core/scene/cameraViews';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import type { AnchorId, CameraView, ChaseTarget, RegionId } from '../ids';
import { liftAboveGround } from './ground';

export type ChaseSource = () => ChaseTarget | null;

export type ChaseView = Extract<CameraView, 'fallChase' | 'burnChase' | 'bayLow' | 'flipChase'>;
export type RegionView = Exclude<CameraView, ChaseView>;

export interface ChaseSpec {
  bearing: number;
  elevation: number;
  spans: number;
}

export const FOLLOW_MODE: FollowMode = 'position';

export const VIEW_DISTANCE: Readonly<Record<CameraView, Required<CameraDistance>>> = {
  towerWide: { min: 30, max: 2500 },
  fallChase: { min: 25, max: 4000 },
  burnChase: { min: 25, max: 3000 },
  bayLow: { min: 25, max: 1500 },
  armsWide: { min: 30, max: 1500 },
  catchClose: { min: 12, max: 400 },
  flipChase: { min: 20, max: 2500 },
};

export const CHASE_VIEWS: Readonly<Record<ChaseView, ChaseSpec>> = {
  fallChase: { bearing: toRadians(55), elevation: toRadians(22), spans: 2.6 },
  burnChase: { bearing: toRadians(20), elevation: toRadians(58), spans: 3.6 },
  bayLow: { bearing: toRadians(30), elevation: toRadians(-35), spans: 2.4 },
  flipChase: { bearing: toRadians(90), elevation: toRadians(6), spans: 2.6 },
};

export const REGION_VIEWS: Readonly<Record<RegionView, FramedView<RegionId>>> = {
  towerWide: {
    region: 'tower',
    direction: [1, 0.18, 0.55],
    margin: 1.08,
    distance: VIEW_DISTANCE.towerWide,
  },
  armsWide: {
    region: 'catchZone',
    direction: [1, 0.05, 0.9],
    margin: 1.05,
    distance: VIEW_DISTANCE.armsWide,
  },
  catchClose: {
    region: 'catchPoint',
    direction: [0.5, 0.06, 1],
    margin: 1.1,
    follow: FOLLOW_MODE,
    distance: VIEW_DISTANCE.catchClose,
  },
};

export const FOLLOWED_ANCHORS: Readonly<Partial<Record<CameraView, AnchorId>>> = {
  catchClose: 'beam',
};

export function chaseDirection(bearing: number, elevation: number): Vector3 {
  const level = Math.cos(elevation);
  return new Vector3(level * Math.cos(bearing), Math.sin(elevation), level * Math.sin(bearing));
}

export function chaseDistance(spec: ChaseSpec, span: number, slopes: FramingSlopes): number {
  return (spec.spans * span) / (2 * Math.min(slopes.horizontal, slopes.vertical));
}

export function chasePose(chase: ChaseTarget, spec: ChaseSpec, slopes: FramingSlopes): CameraPose {
  const target = new Vector3(...chase.position);
  const offset = chaseDirection(spec.bearing, spec.elevation).multiplyScalar(
    chaseDistance(spec, chase.span, slopes),
  );
  return liftAboveGround({ position: target.clone().add(offset), target });
}

function chaseView(source: ChaseSource, view: ChaseView): CustomView {
  const spec = CHASE_VIEWS[view];
  return {
    pose: (slopes) => {
      const chase = source();
      return chase ? chasePose(chase, spec, slopes) : null;
    },
    follow: FOLLOW_MODE,
    distance: VIEW_DISTANCE[view],
  };
}

export function cameraViews(source: ChaseSource): Record<CameraView, ViewSpec<RegionId>> {
  return {
    ...REGION_VIEWS,
    fallChase: chaseView(source, 'fallChase'),
    burnChase: chaseView(source, 'burnChase'),
    bayLow: chaseView(source, 'bayLow'),
    flipChase: chaseView(source, 'flipChase'),
  };
}
