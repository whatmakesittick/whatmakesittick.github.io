import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LabelRoom, rectsOf } from './labelRoom';
import type { Ring } from './outline';

const SIZE = { width: 400, height: 200 };
const NOTHING = { box: null, outline: [], dots: [], lines: [] };

function lookAhead(): PerspectiveCamera {
  const camera = new PerspectiveCamera(90, SIZE.width / SIZE.height);
  camera.updateMatrixWorld();
  return camera;
}

function ball(x = 0): Box3 {
  return new Box3(new Vector3(x - 2, -2, -10), new Vector3(x + 2, 2, -10));
}

const FUNNEL: readonly Ring[] = [
  { at: [0, -5, -10], radiusM: 1, seenFrom: 'side' },
  { at: [0, 0, -10], radiusM: 2, seenFrom: 'side' },
  { at: [0, 5, -10], radiusM: 6, seenFrom: 'side' },
];

describe('the room for the labels', () => {
  it('leaves out the box of the subject', () => {
    const [rect] = rectsOf({ ...NOTHING, box: ball() }, lookAhead(), SIZE);
    expect(rect.left).toBeCloseTo(180);
    expect(rect.right).toBeCloseTo(220);
    expect(rect.top).toBeCloseTo(80);
    expect(rect.bottom).toBeCloseTo(120);
  });

  it('follows the funnel in bands, narrow below and wide above', () => {
    const bands = rectsOf({ ...NOTHING, outline: FUNNEL }, lookAhead(), SIZE);
    const wide = bands.map(({ left, right }) => right - left);
    expect(wide[0]).toBeCloseTo(40);
    expect(wide[1]).toBeCloseTo(120);
    expect(bands[0].top).toBeCloseTo(bands[1].bottom);
  });

  it('goes all the way round a ring that lies on the ground', () => {
    const lying = [0, 1].map((heightM): Ring => ({
      at: [0, heightM - 5, -10],
      radiusM: 4,
      seenFrom: 'above',
    }));
    const [rect] = rectsOf({ ...NOTHING, outline: lying }, lookAhead(), SIZE);
    expect(rect.bottom - rect.top).toBeGreaterThan(40);
  });

  it('keeps the dots of the labels free and leaves them where they are', () => {
    const dot = new Vector3(0, 0, -10);
    const [rect] = rectsOf({ ...NOTHING, dots: [dot] }, lookAhead(), SIZE);
    expect([rect.left, rect.right].map(Math.round)).toEqual([193, 207]);
    expect(dot.toArray()).toEqual([0, 0, -10]);
  });

  it('keeps the arrows of the wind free', () => {
    const arrow = [new Vector3(-4, 0, -10), new Vector3(4, 0, -10)] as const;
    const [rect] = rectsOf({ ...NOTHING, lines: [arrow] }, lookAhead(), SIZE);
    expect([rect.left, rect.right].map(Math.round)).toEqual([153, 247]);
    expect(arrow[0].toArray()).toEqual([-4, 0, -10]);
  });

  it('leaves the labels alone when the subject stands behind the camera', () => {
    const behind = new Box3(new Vector3(-1, -1, 4), new Vector3(1, 1, 6));
    expect(rectsOf({ ...NOTHING, box: behind }, lookAhead(), SIZE)).toEqual([]);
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
    room.keepClear({ ...NOTHING, box: ball() });
    room.keepClear({ ...NOTHING, box: ball(0.01) });
    expect(setObstacles).toHaveBeenCalledOnce();
    room.keepClear(NOTHING);
    expect(setObstacles).toHaveBeenLastCalledWith([]);
    room.dispose();
    expect(removeResize).toHaveBeenCalledOnce();
  });
});
