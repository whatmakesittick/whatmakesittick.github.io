import { Vector3 } from 'three';
import { frameBox } from '@core/scene/frameBox';
import { smoothstep, toRadians } from '@core/math';
import type { CameraDistance, FollowMode } from '@core/scene/camera';
import type { CustomView } from '@core/scene/cameraViews';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionSpec } from '@core/scene/regions';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView, ChaseTarget } from '../ids';
import { liftAboveGround } from './ground';

export interface Subject {
  chase: ChaseTarget;
  beamTop: number;
}

export type SubjectSource = () => Subject | null;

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

export interface Hold {
  rest: number;
  stillBelow: number;
  followAbove: number;
}

export interface FixedSpec extends Heading {
  box: RegionSpec;
  margin: number;
  hold: Hold;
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
    spans: 1.5,
    drop: 0.22,
    subjectRight: 0.16,
  },
};

const OPENING_STAGE: RegionSpec = { x: [-22, 6], y: [20, 152], z: [-29, 13] };
const ARMS_STAGE: RegionSpec = { x: [-22, 10], y: [24, 118], z: [-30, 14] };
const CONTACT: RegionSpec = { x: [-2.5, 2.5], y: [-1.5, 2.5], z: [4, 7] };
const TOWER_HOLD: Hold = { rest: 80, stillBelow: 90, followAbove: 220 };
const ARMS_HOLD: Hold = { rest: 72, stillBelow: 95, followAbove: 220 };
const BEAM_HOLD: Hold = { rest: 0, stillBelow: 2, followAbove: 24 };

export const FIXED_VIEWS: Readonly<Record<FixedView, FixedSpec>> = {
  towerWide: {
    box: OPENING_STAGE,
    bearing: toRadians(15),
    elevation: toRadians(3),
    margin: 1,
    hold: TOWER_HOLD,
  },
  armsWide: {
    box: ARMS_STAGE,
    bearing: toRadians(8),
    elevation: toRadians(-22),
    margin: 0.85,
    hold: ARMS_HOLD,
  },
  catchClose: {
    box: CONTACT,
    bearing: toRadians(78),
    elevation: toRadians(3),
    margin: 2.2,
    hold: BEAM_HOLD,
    onBeam: true,
  },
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

export function stageAnchor({ hold, onBeam }: FixedSpec, { chase, beamTop }: Subject): Vector3 {
  const [x, y, z] = onBeam ? chase.grip : chase.position;
  const base = onBeam ? beamTop : 0;
  const share = smoothstep(y - base, hold.stillBelow, hold.followAbove);
  return new Vector3(x * share, base + (y - base - hold.rest) * share, z * share);
}

export function viewAnchor(view: CameraView, subject: Subject): Vector3 {
  return view in FIXED_VIEWS
    ? stageAnchor(FIXED_VIEWS[view as FixedView], subject)
    : new Vector3(...subject.chase.position);
}

export function fixedPose(spec: FixedSpec, slopes: FramingSlopes, subject: Subject): CameraPose {
  const box = regionFromSpec(spec.box).translate(stageAnchor(spec, subject));
  return liftAboveGround(frameBox(box, viewDirection(spec), slopes, spec.margin));
}

function viewOf(view: CameraView, subject: SubjectSource): CustomView {
  const pose = (slopes: FramingSlopes, found: Subject) =>
    view in FIXED_VIEWS
      ? fixedPose(FIXED_VIEWS[view as FixedView], slopes, found)
      : chasePose(found.chase, CHASE_VIEWS[view as ChaseView], slopes);
  return {
    pose: (slopes) => {
      const found = subject();
      return found && pose(slopes, found);
    },
    follow: FOLLOW_MODE,
    distance: VIEW_DISTANCE[view],
  };
}

export function cameraViews(subject: SubjectSource): Record<CameraView, CustomView> {
  return Object.fromEntries(CAMERA_VIEW_IDS.map((view) => [view, viewOf(view, subject)])) as Record<
    CameraView,
    CustomView
  >;
}
