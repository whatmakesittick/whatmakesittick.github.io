import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Rect } from '@core/scene/labelLayout';
import { LabelRoom } from './labelRoom';

const SIZE = { width: 400, height: 400, safe: { top: 0, right: 0, bottom: 0, left: 0 } } as const;

function marker(x: number): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, 0, -10);
  anchor.updateMatrixWorld();
  return anchor;
}

function build(anchors: ReadonlyMap<string, Object3D>) {
  const setObstacles = vi.fn<(areas: readonly Rect[]) => void>();
  const wanted = new Set(anchors.keys());
  const covered = new Set<string>();
  const stop = vi.fn();
  const room = new LabelRoom(
    {
      anchors: () => anchors,
      wanted: () => wanted,
      isOccluded: (id) => covered.has(id),
      setObstacles,
    },
    {
      onResize: (listener) => {
        listener(SIZE);
        return stop;
      },
    },
  );
  const areas = (): readonly Rect[] => {
    room.update(new PerspectiveCamera(60, 1, 1, 100));
    return setObstacles.mock.lastCall?.[0] ?? [];
  };
  return { room, wanted, covered, stop, setObstacles, areas };
}

const width = ({ left, right }: Rect) => Math.round(right - left);

describe('the room round the dots', () => {
  it('has a box for every dot that shows, wider round an open mark', () => {
    const { wanted, covered, areas } = build(
      new Map([
        ['oval', marker(-1)],
        ['pinKyiv', marker(0)],
        ['pole', marker(1)],
      ]),
    );
    expect(areas().map(width)).toEqual([10, 20, 10]);
    wanted.delete('oval');
    covered.add('pole');
    expect(areas()).toHaveLength(1);
  });

  it('does not push the names aside for a dot that moves', () => {
    const { areas } = build(
      new Map([
        ['reconnection', marker(-1)],
        ['p1', marker(1)],
      ]),
    );
    expect(areas().map(width)).toEqual([20]);
  });

  it('is passed on only when a dot has moved', () => {
    const pin = marker(0);
    const { areas, setObstacles, room, stop } = build(new Map([['pinKyiv', pin]]));
    areas();
    areas();
    expect(setObstacles).toHaveBeenCalledTimes(1);
    pin.position.x = 2;
    pin.updateMatrixWorld();
    areas();
    expect(setObstacles).toHaveBeenCalledTimes(2);
    room.dispose();
    expect(stop).toHaveBeenCalledOnce();
  });
});
