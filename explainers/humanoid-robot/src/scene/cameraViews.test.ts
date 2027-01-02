import { describe, expect, it } from 'vitest';
import { Box3, Object3D, Vector3 } from 'three';
import { HALF_TURN } from '@core/math';
import { framingSlopes, NO_SAFE_AREA } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import type { CustomView } from '@core/scene/cameraViews';
import { regionFromSpec } from '@core/scene/regions';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView } from '../ids';
import {
  BODY_BOXES,
  CAMERA_SHOTS,
  MAX_POLAR_ANGLE,
  cameraViews,
  eyePose,
  polarLimit,
} from './cameraViews';

const SCENE_DISTANCE = { min: 0.12, max: 14 } as const;
const PELVIS = new Vector3(0.05, 0.92, -2.4);
const PHONE: ViewportSize = { width: 390, height: 844, safe: NO_SAFE_AREA };
const LAPTOP: ViewportSize = {
  width: 1440,
  height: 900,
  safe: { top: 64, right: 400, bottom: 0, left: 480 },
};
const PHONE_HEIGHT_SHARE = 0.65;
const WHOLE_BODY_VIEWS: readonly CameraView[] = ['walkFollow', 'walkSide'];
const EYE_REACH_M = 0.55;

function anchorAt(position: Vector3): Object3D {
  const anchor = new Object3D();
  anchor.position.copy(position);
  anchor.updateMatrixWorld(true);
  return anchor;
}

function source(anchor: Object3D) {
  return { region: () => new Box3(), anchor: () => anchor };
}

function bodyBox(view: CameraView): Box3 {
  const spec = BODY_BOXES[view];
  if (!spec) throw new Error(`No body box for ${view}`);
  return regionFromSpec(spec).translate(PELVIS.clone().setY(0));
}

function poseOf(view: CameraView, slopes: FramingSlopes) {
  const spec = cameraViews(source(anchorAt(PELVIS)))[view] as CustomView;
  const pose = spec.pose(slopes);
  if (!pose) throw new Error(`No pose for ${view}`);
  return pose;
}

function heightShare(view: CameraView, slopes: FramingSlopes): number {
  const { position, target } = poseOf(view, slopes);
  const box = bodyBox(view);
  const distance = position.distanceTo(target);
  return (box.max.y - box.min.y) / (2 * distance * slopes.vertical);
}

function cornersInFrame(view: CameraView, slopes: FramingSlopes): boolean {
  const { position, target } = poseOf(view, slopes);
  const forward = target.clone().sub(position).normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward);
  const box = bodyBox(view);
  const corners = [box.min.x, box.max.x].flatMap((x) =>
    [box.min.y, box.max.y].flatMap((y) =>
      [box.min.z, box.max.z].map((z) => new Vector3(x, y, z).sub(position)),
    ),
  );
  return corners.every((corner) => {
    const depth = corner.dot(forward);
    const inWidth = Math.abs(corner.dot(right)) <= depth * slopes.horizontal;
    const inHeight = Math.abs(corner.dot(up)) <= depth * slopes.vertical;
    return inWidth && inHeight;
  });
}

describe('humanoid robot camera views', () => {
  it('keeps every view inside the scene zoom range', () => {
    CAMERA_VIEW_IDS.forEach((id) => {
      const { distance } = CAMERA_SHOTS[id];
      expect(distance.min).toBeGreaterThanOrEqual(SCENE_DISTANCE.min);
      expect(distance.max).toBeLessThanOrEqual(SCENE_DISTANCE.max);
      expect(distance.min).toBeLessThan(distance.max);
    });
  });

  it('follows the walker, holds the fixed views and rides the head in the eye view', () => {
    const views = cameraViews(source(anchorAt(PELVIS)));
    expect(views.walkFollow.follow).toBe('position');
    expect(views.kneeSection.follow).toBe('position');
    expect(views.robotEye.follow).toBe('attitude');
    (['bayClose', 'openBody', 'awakening'] as const).forEach((id) => {
      expect(views[id].follow).toBeUndefined();
      expect('region' in views[id]).toBe(true);
    });
  });

  it('fills most of a phone height with the whole robot', () => {
    const slopes = framingSlopes(PHONE);
    WHOLE_BODY_VIEWS.forEach((view) => {
      expect(heightShare(view, slopes)).toBeGreaterThan(PHONE_HEIGHT_SHARE);
      expect(cornersInFrame(view, slopes)).toBe(true);
    });
  });

  it('keeps the whole robot clear of the gauge on a laptop', () => {
    const slopes = framingSlopes(LAPTOP);
    WHOLE_BODY_VIEWS.forEach((view) => expect(cornersInFrame(view, slopes)).toBe(true));
  });

  it('looks out of the visor along the head', () => {
    const head = anchorAt(new Vector3(0, 1.6, 0));
    head.rotation.y = HALF_TURN;
    head.updateMatrixWorld(true);
    const { position, target } = eyePose(head, null, CAMERA_SHOTS.robotEye.direction);
    expect(position.y).toBeCloseTo(1.6);
    expect(target.z).toBeCloseTo(-EYE_REACH_M);
  });

  it('aims the eye at the work in front of the robot', () => {
    const head = anchorAt(new Vector3(0, 1.6, 0));
    const bay = new Box3(new Vector3(-0.2, 1, 0.3), new Vector3(0, 1.2, 0.5));
    const { position, target } = eyePose(head, bay, CAMERA_SHOTS.robotEye.direction);
    const look = target.clone().sub(position);
    expect(look.length()).toBeCloseTo(EYE_REACH_M);
    expect(look.y).toBeLessThan(0);
    expect(look.z).toBeGreaterThan(0);
  });

  it('lets the camera dip below the target only while it stays above the floor', () => {
    expect(polarLimit(1, 0.5, 0)).toBe(MAX_POLAR_ANGLE);
    expect(polarLimit(0.02, 2, 0)).toBeLessThan(Math.PI / 2);
  });
});
