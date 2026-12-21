import { Quaternion, Vector3 } from 'three';
import type { Box3, Object3D } from 'three';
import { clamp } from '@core/math';
import type { CameraDistance, FollowMode } from '@core/scene/camera';
import type { CustomView, Direction, FramedView, ViewSpec } from '@core/scene/cameraViews';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionSpec } from '@core/scene/regions';
import type { AnchorId, CameraView, RegionId } from '../ids';

export type ShotKind = 'body' | 'close' | 'fixed' | 'eye';

export interface Shot {
  kind: ShotKind;
  anchor: AnchorId;
  region: RegionId;
  direction: Direction;
  margin: number;
  distance: Required<CameraDistance>;
  variants?: Readonly<Record<string, Direction>>;
}

export interface ShotSource {
  region(id: RegionId): Box3 | null;
  anchor(id: AnchorId): Object3D | null;
}

export const MAX_POLAR_ANGLE = 1.75;
export const CAMERA_CLEARANCE_M = 0.05;

const FOLLOW: Readonly<Record<ShotKind, FollowMode | undefined>> = {
  body: 'position',
  close: 'position',
  fixed: undefined,
  eye: 'attitude',
};

const WHOLE_BODY = { min: 0.6, max: 14 } as const;
const CLOSE_UP = { min: 0.12, max: 6 } as const;
const EYE_LIMITS = { min: 0.12, max: 3 } as const;
const EYE_REACH_M = 0.55;
const MIN_GUARD_DISTANCE_M = 0.1;

export const BODY_BOXES: Readonly<Partial<Record<CameraView, RegionSpec>>> = {
  walkFollow: { x: [-0.36, 0.36], y: [0, 1.8], z: [-0.4, 0.4] },
  walkSide: { x: [-0.15, 0.15], y: [-0.13, 1.85], z: [-0.45, 0.6] },
};

export const CAMERA_SHOTS: Readonly<Record<CameraView, Shot>> = {
  walkFollow: {
    kind: 'body',
    anchor: 'robot',
    region: 'robot',
    direction: [0.62, 0.16, 0.77],
    margin: 1.04,
    distance: WHOLE_BODY,
  },
  walkSide: {
    kind: 'body',
    anchor: 'robot',
    region: 'robot',
    direction: [-1, 0.12, -0.36],
    margin: 1,
    distance: WHOLE_BODY,
  },
  kneeSection: {
    kind: 'close',
    anchor: 'rightKnee',
    region: 'rightKnee',
    direction: [-0.85, 0.12, -0.5],
    margin: 1.12,
    distance: CLOSE_UP,
  },
  soleLow: {
    kind: 'close',
    anchor: 'feet',
    region: 'feet',
    direction: [-0.6, 0.27, 0.8],
    margin: 1.1,
    distance: CLOSE_UP,
  },
  forearmClose: {
    kind: 'close',
    anchor: 'rightForearm',
    region: 'rightForearm',
    direction: [-0.9, 0.28, 0.33],
    margin: 0.9,
    distance: CLOSE_UP,
  },
  bayClose: {
    kind: 'fixed',
    anchor: 'bay',
    region: 'bay',
    direction: [-1, 0.1, 0.06],
    margin: 0.85,
    distance: CLOSE_UP,
  },
  openBody: {
    kind: 'fixed',
    anchor: 'unfinished',
    region: 'unfinished',
    direction: [0.6, 0.2, 0.78],
    margin: 1.04,
    distance: WHOLE_BODY,
  },
  awakening: {
    kind: 'fixed',
    anchor: 'unfinished',
    region: 'awakening',
    direction: [-0.66, 0.3, 0.8],
    margin: 0.94,
    distance: WHOLE_BODY,
    variants: { pair: [-1, 0.16, -0.12] },
  },
  robotEye: {
    kind: 'eye',
    anchor: 'head',
    region: 'bay',
    direction: [0, 0, 1],
    margin: 1,
    distance: EYE_LIMITS,
  },
};

function unit(direction: Direction): Vector3 {
  return new Vector3(...direction).normalize();
}

function floorPoint(anchor: Object3D): Vector3 {
  return anchor.getWorldPosition(new Vector3()).setY(0);
}

function bodyPose(view: CameraView, source: ShotSource, slopes: FramingSlopes): CameraPose | null {
  const shot = CAMERA_SHOTS[view];
  const box = BODY_BOXES[view];
  const anchor = source.anchor(shot.anchor);
  if (!box || !anchor) return null;
  const framed = regionFromSpec(box).translate(floorPoint(anchor));
  return frameBox(framed, unit(shot.direction), slopes, shot.margin);
}

function closePose(view: CameraView, source: ShotSource, slopes: FramingSlopes): CameraPose | null {
  const shot = CAMERA_SHOTS[view];
  const box = source.region(shot.region);
  return box ? frameBox(box, unit(shot.direction), slopes, shot.margin) : null;
}

function headForward(anchor: Object3D, forward: Direction): Vector3 {
  return unit(forward).applyQuaternion(anchor.getWorldQuaternion(new Quaternion()));
}

export function eyePose(anchor: Object3D, work: Box3 | null, forward: Direction): CameraPose {
  const position = anchor.getWorldPosition(new Vector3());
  const look = work
    ? work.getCenter(new Vector3()).sub(position).normalize()
    : headForward(anchor, forward);
  return { position, target: position.clone().addScaledVector(look, EYE_REACH_M) };
}

function customView(view: CameraView, source: ShotSource): CustomView {
  const shot = CAMERA_SHOTS[view];
  const pose = (slopes: FramingSlopes): CameraPose | null => {
    if (shot.kind === 'body') return bodyPose(view, source, slopes);
    if (shot.kind === 'close') return closePose(view, source, slopes);
    const anchor = source.anchor(shot.anchor);
    return anchor ? eyePose(anchor, source.region(shot.region), shot.direction) : null;
  };
  return { pose, follow: FOLLOW[shot.kind], distance: shot.distance };
}

function framedView(shot: Shot): FramedView<RegionId> {
  const { region, direction, margin, distance, variants } = shot;
  return {
    region,
    direction: variants ? { '': direction, ...variants } : direction,
    margin,
    distance,
  };
}

export function cameraViews(source: ShotSource): Record<CameraView, ViewSpec<RegionId>> {
  const entries = Object.entries(CAMERA_SHOTS) as [CameraView, Shot][];
  return Object.fromEntries(
    entries.map(([view, shot]) => [
      view,
      shot.kind === 'fixed' ? framedView(shot) : customView(view, source),
    ]),
  ) as Record<CameraView, ViewSpec<RegionId>>;
}

export function polarLimit(targetHeight: number, distance: number, floor: number): number {
  const lowest =
    (floor + CAMERA_CLEARANCE_M - targetHeight) / Math.max(distance, MIN_GUARD_DISTANCE_M);
  return Math.min(MAX_POLAR_ANGLE, Math.acos(clamp(lowest, -1, 1)));
}
