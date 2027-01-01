import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LabelRoom, rectsOf } from './labelRoom';
import type { Ring } from './outline';

const SIZE = { width: 400, height: 200 };
const NOTHING = { box: null, outline: [] };

function lookAhead(): PerspectiveCamera {
  const camera = new PerspectiveCamera(90, SIZE.width / SIZE.height);
  camera.updateMatrixWorld();
  return camera;
}

function ball(x = 0): Box3 {
  return new Box3(new Vector3(x - 2, -2, -10), new Vector3(x + 2, 2, -10));
}

const FUNNEL: readonly Ring[] = [
  { at: [0, -5, -10], radiusM: 1 },
  { at: [0, 0, -10], radiusM: 2 },
  { at: [0, 5, -10], radiusM: 6 },
];

describe('the room for the labels', () => {
  it('leaves out the box of the subject', () => {
    const [rect] = rectsOf({ box: ball(), outline: [] }, lookAhead(), SIZE);
    expect(rect.left).toBeCloseTo(180);
    expect(rect.right).toBeCloseTo(220);
    expect(rect.top).toBeCloseTo(80);
    expect(rect.bottom).toBeCloseTo(120);
  });

  it('follows the funnel in bands, narrow below and wide above', () => {
    const bands = rectsOf({ box: null, outline: FUNNEL }, lookAhead(), SIZE);
    expect(bands.map(({ left, right }) => Math.round(right - left))).toEqual([40, 120]);
    expect(bands[0].top).toBeCloseTo(bands[1].bottom);
  });

  it('leaves the labels alone when the subject stands behind the camera', () => {
    const behind = new Box3(new Vector3(-1, -1, 4), new Vector3(1, 1, 6));
    expect(rectsOf({ box: behind, outline: [] }, lookAhead(), SIZE)).toEqual([]);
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
    room.keepClear(NOTHING);
    expect(setObstacles).not.toHaveBeenCalled();
    room.keepClear({ box: ball(), outline: [] });
    room.keepClear({ box: ball(0.01), outline: [] });
    expect(setObstacles).toHaveBeenCalledOnce();
    room.keepClear(NOTHING);
    expect(setObstacles).toHaveBeenLastCalledWith([]);
    room.dispose();
    expect(removeResize).toHaveBeenCalledOnce();
  });
});
