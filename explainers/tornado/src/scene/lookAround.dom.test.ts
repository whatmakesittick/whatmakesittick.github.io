import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import type { Pose } from '../ids';
import { distanceOf } from './framing';
import { LookAround, turnedOnTheSpot } from './lookAround';
import { SCENE_OPTIONS } from './sceneOptions';

const HEIGHT_PX = 500;
const UP: Pose = { position: [0, 100, 0], target: [0, 200, -60], zoom: 0.6 };

describe('a turn on the spot', () => {
  it('keeps the place and the distance', () => {
    const pose = turnedOnTheSpot(UP, { across: 0.4, down: -0.2 });
    expect(pose.position).toBe(UP.position);
    expect(distanceOf(pose)).toBeCloseTo(distanceOf(UP));
    expect(pose.target[0]).toBeLessThan(0);
    expect(pose.target[1]).toBeLessThan(UP.target[1]);
  });

  it('never tips over at the top or into the ground', () => {
    [9, -9].forEach((down) => {
      const { target } = turnedOnTheSpot(UP, { across: 0, down });
      expect(target[1]).toBeGreaterThan(UP.position[1]);
      expect(target[2]).toBeLessThan(0);
    });
  });
});

describe('the hand that looks around inside the tornado', () => {
  let surface: HTMLElement;
  let rig: CameraRig;
  let hand: LookAround;
  const onTurn = vi.fn();
  const onZoom = vi.fn();

  beforeEach(() => {
    onTurn.mockClear();
    onZoom.mockClear();
    surface = document.createElement('canvas');
    Object.defineProperty(surface, 'clientHeight', { value: HEIGHT_PX });
    surface.setPointerCapture = vi.fn();
    rig = new CameraRig(document.createElement('canvas'), SCENE_OPTIONS.camera);
    hand = new LookAround(rig, surface, onTurn, onZoom);
  });

  const move = (type: string, clientX: number, clientY: number, pointerId = 1) =>
    surface.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId, button: 0 }));

  it('takes over from the orbit only while it is in use', () => {
    move('pointerdown', 0, 0);
    move('pointermove', 50, 0);
    expect(onTurn).not.toHaveBeenCalled();
    hand.use(true);
    expect(rig.controls.enabled).toBe(false);
    move('pointerdown', 0, 0);
    move('pointermove', 50, 20);
    expect(onTurn).toHaveBeenCalledOnce();
    const { across, down } = onTurn.mock.lastCall?.[0] ?? {};
    expect(across / down).toBeCloseTo(50 / 20);
    hand.use(false);
    expect(rig.controls.enabled).toBe(true);
  });

  it('lets go when the capture is lost', () => {
    hand.use(true);
    move('pointerdown', 0, 0);
    move('lostpointercapture', 0, 0);
    move('pointermove', 50, 0);
    expect(onTurn).not.toHaveBeenCalled();
  });

  it('takes the wheel from the page only while it is in use', () => {
    const roll = () => {
      const event = new WheelEvent('wheel', { deltaY: -100, cancelable: true });
      surface.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(roll()).toBe(false);
    hand.use(true);
    expect(roll()).toBe(true);
    expect(onZoom).toHaveBeenCalledOnce();
    expect(onZoom.mock.lastCall?.[0]).toBeGreaterThan(1);
  });

  it('follows one finger only, and lets go', () => {
    hand.use(true);
    move('pointerdown', 0, 0);
    move('pointermove', 50, 0, 2);
    move('pointerup', 0, 0);
    move('pointermove', 50, 0);
    expect(onTurn).not.toHaveBeenCalled();
    hand.dispose();
    move('pointerdown', 0, 0);
    move('pointermove', 50, 0);
    expect(onTurn).not.toHaveBeenCalled();
    expect(rig.controls.enabled).toBe(true);
  });
});
