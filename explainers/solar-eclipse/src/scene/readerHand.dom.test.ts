import { Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import { CAMERA_VIEW_IDS } from '../ids';
import { ReaderHand, handFor } from './readerHand';
import { SCENE_OPTIONS } from './sceneOptions';

const HEIGHT_PX = 500;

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
    rig.camera.position.set(0, 7, 0);
    rig.controls.target.set(0, 7, -100);
    hand = new ReaderHand(rig, surface, onGrab);
  });

  const move = (type: string, clientX: number, clientY: number, pointerId = 1) =>
    surface.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId, button: 0 }));
  const drag = (across: number, down: number) => {
    move('pointerdown', 0, 0);
    move('pointermove', across, down);
    move('pointerup', across, down);
  };

  it('is a hand that fits each view', () => {
    const hands = Object.fromEntries(CAMERA_VIEW_IDS.map((view) => [view, handFor(view)]));
    expect(hands).toMatchObject({
      shadow: 'orbit',
      globe: 'orbit',
      horizon: 'look',
      floor: 'none',
      disc: 'slide',
      crown: 'slide',
    });
  });

  it('turns the head on the ground, without a step', () => {
    hand.use('horizon');
    expect(rig.controls.enabled).toBe(false);
    drag(-100, 0);
    expect(onGrab).toHaveBeenCalledOnce();
    expect(rig.camera.position.distanceTo(new Vector3(0, 7, 0))).toBeLessThan(1e-9);
    expect(rig.controls.target.x).toBeGreaterThan(0);
    expect(rig.controls.target.distanceTo(rig.camera.position)).toBeCloseTo(100);
    drag(0, 100_000);
    expect(rig.controls.target.y).toBeGreaterThan(7);
    expect(Math.hypot(rig.controls.target.x, rig.controls.target.z)).toBeGreaterThan(10);
  });

  it('follows one finger only, and lets go', () => {
    hand.use('horizon');
    move('pointerdown', 0, 0);
    move('pointermove', 50, 0, 2);
    expect(rig.controls.target.x).toBeCloseTo(0);
    move('pointerup', 0, 0);
    move('pointermove', 50, 0);
    expect(rig.controls.target.x).toBeCloseTo(0);
  });

  it('looks only at its feet while it looks at the floor', () => {
    hand.use('floor');
    drag(50, 0);
    expect(rig.controls.enabled).toBe(false);
    expect(onGrab).not.toHaveBeenCalled();
  });

  it('slides the picture of the Sun, but not out of sight', () => {
    hand.use('crown');
    expect(rig.controls).toMatchObject({ enabled: true, enableRotate: false });
    rig.camera.position.set(9, 0, 10);
    rig.controls.target.set(9, 0, 0);
    rig.controls.dispatchEvent({ type: 'change' });
    expect(rig.controls.target.x).toBeCloseTo(1.5);
    expect(rig.camera.position.x).toBeCloseTo(1.5);
    hand.use('shadow');
    expect(rig.controls).toMatchObject({ enabled: true, enableRotate: true });
  });

  it('lets go for good', () => {
    hand.use('horizon');
    hand.dispose();
    drag(50, 0);
    rig.controls.dispatchEvent({ type: 'start' });
    expect(onGrab).not.toHaveBeenCalled();
  });
});
