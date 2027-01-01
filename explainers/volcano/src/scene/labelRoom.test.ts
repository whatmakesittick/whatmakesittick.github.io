import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LabelRoom, rectOf } from './labelRoom';
import type { Cover } from './labelRoom';

const SIZE = { width: 400, height: 200 };
const NONE = { left: 0, right: 0, top: 0, bottom: 0 };

function lookAhead(): PerspectiveCamera {
  const camera = new PerspectiveCamera(90, SIZE.width / SIZE.height);
  camera.updateMatrixWorld();
  return camera;
}

function cover(at: readonly [number, number, number], change: Partial<Cover> = {}): Cover {
  return { at: new Vector3(...at), radius: 0, aroundPx: NONE, ...change };
}

describe('the room for the labels', () => {
  it('puts a box round a ball and round a number', () => {
    const camera = lookAhead();
    const ball = rectOf(cover([0, 0, -10], { radius: 2 }), camera, SIZE);
    expect(ball.left).toBeCloseTo(180);
    expect(ball.right).toBeCloseTo(220);
    expect(ball.top).toBeCloseTo(80);
    expect(ball.bottom).toBeCloseTo(120);
    const aroundPx = { left: 0, right: 40, top: -8, bottom: 8 };
    const number = rectOf(cover([10, 5, -10], { aroundPx }), camera, SIZE);
    expect(number.left).toBeCloseTo(300);
    expect(number.right).toBeCloseTo(340);
    expect(number.top).toBeCloseTo(42);
    expect(number.bottom).toBeCloseTo(58);
  });

  it('tells the labels only what changed', () => {
    const setObstacles = vi.fn();
    const removeResize = vi.fn();
    const room = new LabelRoom({
      labels: { setObstacles },
      rig: { camera: lookAhead() },
      viewport: {
        onResize: (listener: (size: typeof SIZE) => void) => {
          listener(SIZE);
          return removeResize;
        },
      },
    } as unknown as ConstructorParameters<typeof LabelRoom>[0]);
    room.keepClear([]);
    expect(setObstacles).not.toHaveBeenCalled();
    room.keepClear([cover([0, 0, -10], { radius: 2 })]);
    room.keepClear([cover([0.01, 0, -10], { radius: 2 })]);
    expect(setObstacles).toHaveBeenCalledOnce();
    room.keepClear([]);
    expect(setObstacles).toHaveBeenLastCalledWith([]);
    room.dispose();
    expect(removeResize).toHaveBeenCalledOnce();
  });
});
