import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ViewLimits } from './viewLimits';

const GOAL = { distance: { min: 10, max: 20 }, maxPolarAngle: 1 };

function rigAt(distance: number, polar: number) {
  const state = { polar };
  const camera = new PerspectiveCamera();
  camera.position.set(0, distance, 0);
  const controls = { target: new Vector3(), maxPolarAngle: 0.2, getPolarAngle: () => state.polar };
  const rig = { camera, controls, setDistanceLimits: vi.fn() };
  const move = (nextDistance: number, nextPolar: number) => {
    camera.position.set(0, nextDistance, 0);
    state.polar = nextPolar;
  };
  return { rig, limits: new ViewLimits(rig as never), move };
}

describe('starlink view limits', () => {
  it('holds the limits of the view at once when the camera is inside them', () => {
    const { rig, limits } = rigAt(15, 0.5);
    limits.closeOn(GOAL);
    expect(rig.setDistanceLimits).toHaveBeenLastCalledWith(GOAL.distance);
    expect(rig.controls.maxPolarAngle).toBe(1);
    rig.setDistanceLimits.mockClear();
    limits.update();
    expect(rig.setDistanceLimits).not.toHaveBeenCalled();
  });

  it('closes behind a camera that comes in from far away and from below', () => {
    const { rig, limits, move } = rigAt(400, 2);
    limits.closeOn(GOAL);
    expect(rig.setDistanceLimits).toHaveBeenLastCalledWith({ min: 10, max: 400 });
    expect(rig.controls.maxPolarAngle).toBe(2);
    move(100, 1.4);
    limits.update();
    expect(rig.setDistanceLimits).toHaveBeenLastCalledWith({ min: 10, max: 100 });
    expect(rig.controls.maxPolarAngle).toBe(1.4);
    move(16, 0.7);
    limits.update();
    expect(rig.setDistanceLimits).toHaveBeenLastCalledWith(GOAL.distance);
    expect(rig.controls.maxPolarAngle).toBe(1);
  });

  it('lets a close camera back away and never opens again', () => {
    const { rig, limits, move } = rigAt(2, 0.5);
    limits.closeOn(GOAL);
    expect(rig.setDistanceLimits).toHaveBeenLastCalledWith({ min: 2, max: 20 });
    move(6, 0.5);
    limits.update();
    move(3, 0.5);
    limits.update();
    expect(rig.setDistanceLimits).toHaveBeenLastCalledWith({ min: 6, max: 20 });
  });
});
