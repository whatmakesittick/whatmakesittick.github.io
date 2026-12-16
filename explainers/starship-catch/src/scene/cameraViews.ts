import type { Box3 } from 'three';
import { Vector3 } from 'three';
import { frameBox } from '@core/scene/frameBox';
import { toRadians } from '@core/math';
import type { CameraDistance, FollowMode } from '@core/scene/camera';
import type { CustomView, ViewSpec } from '@core/scene/cameraViews';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionSpec } from '@core/scene/regions';
import type { AnchorId, CameraView, ChaseTarget, RegionId } from '../ids';
import { liftAboveGround } from './ground';

export type ChaseSource = () => ChaseTarget | null;
export type HeightSource = () => number | null;

export interface ViewSources {
  chase: ChaseSource;
  beamTop: HeightSource;
}

export type ChaseView = Extract<CameraView, 'fallChase' | 'burnChase' | 'bayLow' | 'flipChase'>;
export type FixedView = Exclude<CameraView, ChaseView>;

interface Heading {
  bearing: number;
  elevation: number;
}

export interface ChaseSpec extends Heading {
  spans: number;
  drop?: number;
  subjectRight?: number;
}

export interface FixedSpec extends Heading {
  box: RegionSpec;
  margin: number;
  onBeam?: boolean;
}

const FOLLOW_MODE: FollowMode = 'position';
const UP = new Vector3(0, 1, 0);

export const VIEW_DISTANCE: Readonly<Record<CameraView, Required<CameraDistance>>> = {
  towerWide: { min: 30, max: 2500 },
  fallChase: { min: 25, max: 4000 },
  burnChase: { min: 25, max: 3000 },
  bayLow: { min: 15, max: 1500 },
  armsWide: { min: 30, max: 1500 },
  catchClose: { min: 8, max: 400 },
  flipChase: { min: 20, max: 2500 },
};

export const CHASE_VIEWS: Readonly<Record<ChaseView, ChaseSpec>> = {
  fallChase: { bearing: toRadians(100), elevation: toRadians(8), spans: 1.6 },
  burnChase: { bearing: toRadians(125), elevation: toRadians(9), spans: 1.45, drop: 0.14 },
  bayLow: { bearing: toRadians(30), elevation: toRadians(-78), spans: 0.9 },
  flipChase: {
    bearing: toRadians(80),
    elevation: toRadians(4),
    spans: 1.4,
    drop: 0.22,
    subjectRight: 0.24,
  },
};

const OPENING_STAGE: RegionSpec = { x: [-22, 6], y: [20, 152], z: [-29, 13] };
const ARMS_STAGE: RegionSpec = { x: [-22, 10], y: [24, 118], z: [-30, 14] };
const CONTACT: RegionSpec = { x: [-2.5, 2.5], y: [-1.5, 2.5], z: [4, 7] };

export const FIXED_VIEWS: Readonly<Record<FixedView, FixedSpec>> = {
  towerWide: { box: OPENING_STAGE, bearing: toRadians(15), elevation: toRadians(3), margin: 1 },
  armsWide: { box: ARMS_STAGE, bearing: toRadians(8), elevation: toRadians(-22), margin: 0.85 },
  catchClose: {
    box: CONTACT,
    bearing: toRadians(78),
    elevation: toRadians(3),
    margin: 2.2,
    onBeam: true,
  },
};

export const FOLLOWED_ANCHORS: Readonly<Partial<Record<CameraView, AnchorId>>> = {
  catchClose: 'beam',
};

export function viewDirection({ bearing, elevation }: Heading): Vector3 {
  const level = Math.cos(elevation);
  return new Vector3(level * Math.cos(bearing), Math.sin(elevation), level * Math.sin(bearing));
}

export function chaseDistance(spec: ChaseSpec, span: number, slopes: FramingSlopes): number {
  return (spec.spans * span) / (2 * Math.min(slopes.horizontal, slopes.vertical));
}

export function chasePose(chase: ChaseTarget, spec: ChaseSpec, slopes: FramingSlopes): CameraPose {
  const target = new Vector3(...chase.position);
  target.y -= (spec.drop ?? 0) * chase.span;
  const direction = viewDirection(spec);
  const screenRight = new Vector3().crossVectors(direction, UP).negate().normalize();
  target.addScaledVector(screenRight, -(spec.subjectRight ?? 0) * chase.span);
  const offset = direction.multiplyScalar(chaseDistance(spec, chase.span, slopes));
  return liftAboveGround({ position: target.clone().add(offset), target });
}

export function fixedBox(spec: FixedSpec, beamTop: number): Box3 {
  const box = regionFromSpec(spec.box);
  return spec.onBeam ? box.translate(new Vector3(0, beamTop, 0)) : box;
}

export function fixedPose(spec: FixedSpec, slopes: FramingSlopes, beamTop: number): CameraPose {
  const box = fixedBox(spec, beamTop);
  return liftAboveGround(frameBox(box, viewDirection(spec), slopes, spec.margin));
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

function fixedView(beamTop: HeightSource, view: FixedView): CustomView {
  const spec = FIXED_VIEWS[view];
  return {
    pose: (slopes) => {
      const top = beamTop();
      return top === null ? null : fixedPose(spec, slopes, top);
    },
    follow: FOLLOWED_ANCHORS[view] ? FOLLOW_MODE : undefined,
    distance: VIEW_DISTANCE[view],
  };
}

export function cameraViews({
  chase,
  beamTop,
}: ViewSources): Record<CameraView, ViewSpec<RegionId>> {
  return {
    towerWide: fixedView(beamTop, 'towerWide'),
    armsWide: fixedView(beamTop, 'armsWide'),
    catchClose: fixedView(beamTop, 'catchClose'),
    fallChase: chaseView(chase, 'fallChase'),
    burnChase: chaseView(chase, 'burnChase'),
    bayLow: chaseView(chase, 'bayLow'),
    flipChase: chaseView(chase, 'flipChase'),
  };
}
