import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_POLAR_ANGLE, MIN_CAMERA_HEIGHT_M, cameraPolarLimit } from '../model';
import { GroundGuard, liftAboveGround } from './ground';
import type { GuardedRig } from './ground';

function fakeRig(target: Vector3, position: Vector3) {
  const listeners: (() => void)[] = [];
  const camera = new PerspectiveCamera();
  camera.position.copy(position);
  const rig = {
    camera,
    controls: { target, maxPolarAngle: 0 },
    onChange: (listener: () => void) => {
      listeners.push(listener);
      return () => listeners.splice(listeners.indexOf(listener), 1);
    },
  };
  return { rig, notify: () => listeners.forEach((listener) => listener()) };
}

describe('ground guard', () => {
  it('lifts a pose under the ground to the lowest camera height', () => {
    const target = new Vector3(0, 60, 0);
    const lifted = liftAboveGround({ position: new Vector3(300, -200, 100), target });
    expect(lifted.position.y).toBeCloseTo(MIN_CAMERA_HEIGHT_M, 6);
    expect(lifted.position.distanceTo(target)).toBeCloseTo(Math.hypot(300, 260, 100), 6);
    const above = { position: new Vector3(300, 200, 100), target };
    expect(liftAboveGround(above)).toBe(above);
  });

  it('limits the orbit to the camera height and counts the anchor drop the rig will follow', () => {
    const target = new Vector3(0, 100, 0);
    const { rig, notify } = fakeRig(target, new Vector3(0, 100, 400));
    const guard = new GroundGuard(rig as unknown as GuardedRig);
    const anchor = new Object3D();
    anchor.position.set(0, 100, 0);
    guard.track(anchor);
    expect(rig.controls.maxPolarAngle).toBeCloseTo(cameraPolarLimit(100, 400), 9);
    anchor.position.y = 40;
    guard.update();
    expect(rig.controls.maxPolarAngle).toBeCloseTo(cameraPolarLimit(40, 400), 9);
    guard.release();
    notify();
    expect(rig.controls.maxPolarAngle).toBe(MAX_POLAR_ANGLE);
    guard.track(null);
    notify();
    expect(rig.controls.maxPolarAngle).toBeCloseTo(cameraPolarLimit(100, 400), 9);
    guard.dispose();
  });

  it('lets the camera under a high vehicle and keeps it above the ground near it', () => {
    expect(cameraPolarLimit(20000, 600)).toBe(MAX_POLAR_ANGLE);
    expect(cameraPolarLimit(40, 600)).toBeLessThan(Math.PI / 2 + 0.07);
  });
});
