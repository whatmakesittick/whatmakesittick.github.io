import { Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import { ReaderHand } from './readerHand';
import { SCENE_OPTIONS } from './sceneOptions';
import { radiiAt } from './stage';

const HEIGHT_PX = 500;
const STAND = new Vector3(0, 2, 0);

describe('the hand of the reader', () => {
  let surface: HTMLElement;
  let rig: CameraRig;
  let hand: ReaderHand;
  const onGrab = vi.fn();

  beforeEach(() => {
    onGrab.mockClear();
    surface = document.createElement('canvas');
    Object.defineProperty(surface, 'clientHeight', { value: HEIGHT_PX });
    surface.setPointerCapture = vi.fn();
    rig = new CameraRig(document.createElement('canvas'), SCENE_OPTIONS.camera);
    rig.camera.position.copy(STAND);
    rig.controls.target.set(0, 2, -100);
    hand = new ReaderHand(rig, surface, onGrab);
  });

  const move = (type: string, clientX: number, clientY: number, pointerId = 1) =>
    surface.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId, button: 0 }));
  const drag = (across: number, down: number) => {
    move('pointerdown', 0, 0);
    move('pointermove', across, down);
    move('pointerup', across, down);
  };

  it('turns the head on the ground, without a step', () => {
    hand.use('ground');
    expect(rig.controls.enabled).toBe(false);
    drag(-100, 0);
    expect(onGrab).toHaveBeenCalledOnce();
    expect(rig.camera.position.distanceTo(STAND)).toBeLessThan(1e-9);
    expect(rig.controls.target.x).toBeGreaterThan(0);
    expect(rig.controls.target.distanceTo(rig.camera.position)).toBeCloseTo(100);
    drag(0, 100_000);
    expect(Math.hypot(rig.controls.target.x, rig.controls.target.z)).toBeGreaterThan(5);
  });

  it('follows one finger only, and lets go', () => {
    hand.use('ground');
    move('pointerdown', 0, 0);
    move('pointermove', 50, 0, 2);
    expect(rig.controls.target.x).toBeCloseTo(0);
    move('pointerup', 0, 0);
    move('pointermove', 50, 0);
    expect(rig.controls.target.x).toBeCloseTo(0);
  });

  it('goes round the Earth and the field', () => {
    (['orbit', 'field'] as const).forEach((sight) => {
      hand.use(sight);
      expect(rig.controls.enabled).toBe(true);
      drag(50, 0);
    });
    expect(onGrab).not.toHaveBeenCalled();
    rig.controls.dispatchEvent({ type: 'start' });
    expect(onGrab).toHaveBeenCalledOnce();
  });

  it('stays above the ground in orbit', () => {
    hand.use('orbit');
    rig.controls.target.set(0, 1, 0);
    rig.camera.position.set(0, 0.5, 0);
    rig.controls.dispatchEvent({ type: 'change' });
    expect(rig.camera.position.length()).toBeCloseTo(radiiAt(80));
  });

  it('lets go for good', () => {
    hand.use('ground');
    hand.dispose();
    drag(50, 0);
    rig.controls.dispatchEvent({ type: 'start' });
    expect(onGrab).not.toHaveBeenCalled();
  });
});
