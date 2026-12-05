import { Box3, Object3D, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraRig } from './camera';
import type { CameraOptions } from './camera';
import { toRadians } from '../math';
import {
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_MAX_POLAR,
  CAMERA_NEAR,
  CAMERA_TWEEN_SECONDS,
} from './constants';
import type { CameraPose } from './frameBox';
import { NO_SAFE_AREA } from './lens';
import type { ViewportSize } from './lens';

const FRAME_SECONDS = 1 / 60;
const CLOSE_UP: CameraPose = { position: new Vector3(0, 3, 4), target: new Vector3(0, 0, 0) };
const SIDE_VIEW: CameraPose = { position: new Vector3(4, 1, 0), target: new Vector3(0, 1, 0) };
const MOVE = new Vector3(3, 1, -2);
const SHORT_MOVE = new Vector3(0.01, 0, 0);
const BOUNDS = new Box3(new Vector3(-2, 0, -2), new Vector3(2, 4, 2));
const VIEWPORT: ViewportSize = { width: 800, height: 600, safe: NO_SAFE_AREA };
const SCENE_DISTANCE = { min: 3, max: 50 };
const VIEW_MIN_DISTANCE = 1;
const DEFAULT_FLOOR_MARGIN = 1;
const GROUND_TARGET: CameraPose = { position: new Vector3(0, 2, 4), target: new Vector3(0, 0, 0) };

function expectVector(actual: Vector3, expected: [number, number, number]): void {
  actual.toArray().forEach((value, index) => expect(value).toBeCloseTo(expected[index]));
}

function fakeCanvas(): HTMLElement {
  const root = new EventTarget();
  return Object.assign(new EventTarget(), {
    style: {},
    ownerDocument: root,
    getRootNode: () => root,
  }) as unknown as HTMLElement;
}

function expectPose(rig: CameraRig, pose: CameraPose, offset = new Vector3()): void {
  expect(rig.camera.position.distanceTo(pose.position.clone().add(offset))).toBeCloseTo(0);
  expect(rig.controls.target.distanceTo(pose.target.clone().add(offset))).toBeCloseTo(0);
}

function boundedRig(options: CameraOptions = {}): CameraRig {
  const rig = new CameraRig(fakeCanvas(), options);
  rig.setViewport(VIEWPORT);
  rig.setBounds(BOUNDS, 0);
  return rig;
}

function distanceLimits(rig: CameraRig): [min: number, max: number] {
  return [rig.controls.minDistance, rig.controls.maxDistance];
}

function followingRig(anchor: Object3D): CameraRig {
  const rig = new CameraRig(fakeCanvas());
  rig.follow(anchor);
  rig.jumpTo(CLOSE_UP);
  return rig;
}

describe('CameraRig', () => {
  it('uses the default camera planes and orbit limit', () => {
    const rig = new CameraRig(fakeCanvas());
    expect(rig.camera.near).toBe(CAMERA_NEAR);
    expect(rig.camera.far).toBe(CAMERA_FAR);
    expect(rig.controls.maxPolarAngle).toBe(CAMERA_MAX_POLAR);
    rig.dispose();
  });

  it('keeps the target a metre above the floor unless the explainer sets its own margin', () => {
    const lifted = new CameraRig(fakeCanvas());
    lifted.setBounds(BOUNDS, BOUNDS.min.y);
    lifted.jumpTo(GROUND_TARGET);
    lifted.update(FRAME_SECONDS);
    expect(lifted.controls.target.y).toBeCloseTo(DEFAULT_FLOOR_MARGIN);
    expect(lifted.camera.position.y).toBeCloseTo(GROUND_TARGET.position.y + DEFAULT_FLOOR_MARGIN);
    lifted.dispose();

    const grounded = new CameraRig(fakeCanvas(), { floorMargin: 0 });
    grounded.setBounds(BOUNDS, BOUNDS.min.y);
    grounded.jumpTo(GROUND_TARGET);
    grounded.update(FRAME_SECONDS);
    expect(grounded.controls.target.y).toBeCloseTo(0);
    grounded.dispose();
  });

  it('applies the camera planes and orbit limit an explainer asks for', () => {
    const rig = new CameraRig(fakeCanvas(), { near: 2, far: 9000, maxPolarAngle: 2 });
    expect(rig.camera.near).toBe(2);
    expect(rig.camera.far).toBe(9000);
    expect(rig.controls.maxPolarAngle).toBe(2);
    rig.dispose();
  });

  it('widens the lens and the framing when an explainer asks for a field of view', () => {
    const standard = new CameraRig(fakeCanvas());
    const wide = new CameraRig(fakeCanvas(), { fov: 40 });
    standard.setViewport(VIEWPORT);
    wide.setViewport(VIEWPORT);
    expect(standard.camera.fov).toBeCloseTo(CAMERA_FOV);
    expect(wide.camera.fov).toBeCloseTo(40);
    expect(wide.framing().vertical).toBeCloseTo(Math.tan(toRadians(20)));
    expect(wide.framing().horizontal / standard.framing().horizontal).toBeCloseTo(
      Math.tan(toRadians(20)) / Math.tan(toRadians(CAMERA_FOV / 2)),
    );
    standard.dispose();
    wide.dispose();
  });

  it('lets explicit distance limits win over the ones derived from the bounds', () => {
    const rig = boundedRig({ distance: SCENE_DISTANCE });
    expect(distanceLimits(rig)).toEqual([SCENE_DISTANCE.min, SCENE_DISTANCE.max]);
  });

  it('keeps a limit derived from the bounds when no explicit one is given', () => {
    const [, derivedMax] = distanceLimits(boundedRig());
    const rig = boundedRig({ distance: { min: SCENE_DISTANCE.min } });
    expect(distanceLimits(rig)).toEqual([SCENE_DISTANCE.min, derivedMax]);
  });

  it('puts view limits over the scene ones until they are cleared', () => {
    const rig = boundedRig({ distance: SCENE_DISTANCE });
    rig.setDistanceLimits({ min: VIEW_MIN_DISTANCE });
    expect(distanceLimits(rig)).toEqual([VIEW_MIN_DISTANCE, SCENE_DISTANCE.max]);
    rig.setDistanceLimits({});
    expect(distanceLimits(rig)).toEqual([SCENE_DISTANCE.min, SCENE_DISTANCE.max]);
  });

  it('keeps the framing fixed relative to a moving anchor', () => {
    const anchor = new Object3D();
    const rig = followingRig(anchor);
    anchor.position.copy(MOVE);
    rig.update(FRAME_SECONDS);
    expectPose(rig, CLOSE_UP, MOVE);
  });

  it('swings round an anchor that turns about the vertical when following its heading', () => {
    const anchor = new Object3D();
    const rig = new CameraRig(fakeCanvas());
    rig.follow(anchor, 'heading');
    rig.jumpTo(CLOSE_UP);
    anchor.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    rig.update(FRAME_SECONDS);
    expect(rig.camera.position.toArray().map((v) => Math.round(v))).toEqual([4, 3, 0]);
    expect(rig.controls.target.toArray().map((v) => Math.round(v))).toEqual([0, 0, 0]);
    expect(rig.camera.up.toArray()).toEqual([0, 1, 0]);
    rig.dispose();
  });

  it('banks with an anchor when following its attitude, and stands upright again afterwards', () => {
    const anchor = new Object3D();
    const rig = new CameraRig(fakeCanvas());
    rig.follow(anchor, 'attitude');
    rig.jumpTo(CLOSE_UP);
    anchor.rotation.z = Math.PI / 4;
    rig.update(FRAME_SECONDS);
    const side = 3 * Math.SQRT1_2;
    expectVector(rig.camera.position, [-side, side, 4]);
    expectVector(rig.camera.up, [-Math.SQRT1_2, Math.SQRT1_2, 0]);
    rig.follow(null);
    expect(rig.camera.up.toArray()).toEqual([0, 1, 0]);
    rig.dispose();
  });

  it('follows an anchor that moves with its parent', () => {
    const parent = new Object3D();
    const anchor = new Object3D();
    parent.add(anchor);
    const rig = followingRig(anchor);
    parent.position.copy(MOVE);
    rig.update(FRAME_SECONDS);
    expectPose(rig, CLOSE_UP, MOVE);
  });

  it('carries a camera tween along with the anchor', () => {
    const anchor = new Object3D();
    const rig = followingRig(anchor);
    rig.tweenTo(SIDE_VIEW);
    anchor.position.copy(MOVE);
    rig.update(CAMERA_TWEEN_SECONDS);
    expectPose(rig, SIDE_VIEW, MOVE);
  });

  it('takes a new pose as it is at the moment it is given', () => {
    const anchor = new Object3D();
    const rig = followingRig(anchor);
    anchor.position.copy(MOVE);
    rig.jumpTo(SIDE_VIEW);
    rig.update(FRAME_SECONDS);
    expectPose(rig, SIDE_VIEW);
  });

  it('does not shift when the same anchor is followed again', () => {
    const anchor = new Object3D();
    const rig = followingRig(anchor);
    anchor.position.copy(MOVE);
    rig.follow(anchor);
    rig.update(FRAME_SECONDS);
    expectPose(rig, CLOSE_UP);
  });

  it('stops following once the anchor is cleared', () => {
    const anchor = new Object3D();
    const rig = followingRig(anchor);
    rig.follow(null);
    anchor.position.copy(MOVE);
    rig.update(FRAME_SECONDS);
    expectPose(rig, CLOSE_UP);
  });

  it('tells its listeners while the camera moves and stops once it settles', () => {
    const rig = boundedRig();
    rig.jumpTo(CLOSE_UP);
    const listener = vi.fn();
    rig.onChange(listener);
    rig.tweenTo(SIDE_VIEW);
    expect(listener).toHaveBeenCalledTimes(1);
    for (let time = 0; time <= CAMERA_TWEEN_SECONDS; time += FRAME_SECONDS)
      rig.update(FRAME_SECONDS);
    const moves = listener.mock.calls.length;
    expect(moves).toBeGreaterThan(1);
    rig.update(FRAME_SECONDS);
    rig.update(FRAME_SECONDS);
    expect(listener).toHaveBeenCalledTimes(moves);
    rig.dispose();
  });

  it('tells its listeners on every frame of a move too short for the controls to notice', () => {
    const rig = boundedRig({ distance: { min: 0 } });
    rig.jumpTo(CLOSE_UP);
    const listener = vi.fn();
    rig.onChange(listener);
    rig.tweenTo({ position: CLOSE_UP.position.clone().add(SHORT_MOVE), target: SHORT_MOVE });
    rig.update(FRAME_SECONDS);
    rig.update(FRAME_SECONDS);
    expect(listener).toHaveBeenCalledTimes(3);
    rig.dispose();
  });
});
