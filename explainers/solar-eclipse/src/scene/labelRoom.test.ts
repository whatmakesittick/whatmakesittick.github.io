import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Rect } from '@core/scene/labelLayout';
import type { Inputs } from '../ids';
import { OPENING, assemblyStateOf } from '../model';
import { FIELD_DEG, areaOf, poseOf } from './framing';
import { LabelRoom } from './labelRoom';
import { DESKTOP } from '@core/scene/stages.testkit';

function marker(x: number, y = 0, z = 0): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, y, z);
  anchor.updateMatrixWorld();
  return anchor;
}

function build(anchors: ReadonlyMap<string, Object3D> = new Map()) {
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
        listener(DESKTOP);
        return stop;
      },
    },
  );
  const areas = (change: Partial<Inputs> = {}, unit = 50): readonly Rect[] => {
    const state = assemblyStateOf({ ...OPENING, ...change }, unit);
    const { position, target, near, far, zoom } = poseOf(state, areaOf(DESKTOP));
    const camera = new PerspectiveCamera(FIELD_DEG, DESKTOP.width / DESKTOP.height, near, far);
    camera.zoom = zoom;
    camera.position.copy(position);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    room.update(camera, state);
    return setObstacles.mock.lastCall?.[0] ?? [];
  };
  return { room, wanted, covered, stop, setObstacles, areas };
}

const width = ({ left, right }: Rect) => right - left;

describe('the room round what must stay free', () => {
  it('has a box for every name that shows, wider round an open mark', () => {
    const { wanted, covered, areas } = build(
      new Map([
        ['corona', marker(0.2)],
        ['pinLuxor', marker(0.3)],
        ['streamer', marker(0.4)],
      ]),
    );
    const disc: Partial<Inputs> = { sight: 'sun', preset: 'discs' };
    expect(areas(disc).map(width).map(Math.round)).toEqual([10, 20, 10]);
    wanted.delete('corona');
    covered.add('streamer');
    expect(areas(disc)).toHaveLength(1);
  });

  it('keeps the dark spot free in space, while it is on the Earth', () => {
    const { areas } = build();
    const [spot] = areas({ preset: 'track' }, 50);
    expect(width(spot)).toBeGreaterThan(20);
    expect(spot.left).toBeGreaterThan(0);
    expect(spot.right).toBeLessThan(DESKTOP.width);
    expect(areas({ preset: 'track' }, 2)).toHaveLength(0);
    expect(areas({ preset: 'months' }, 50)).toHaveLength(0);
  });

  it('keeps the black Sun free on the ground and in the crown', () => {
    const { areas } = build();
    const [sun] = areas({ sight: 'ground', preset: 'ground' }, 50);
    expect(width(sun)).toBeGreaterThan(20);
    expect(sun.top).toBeGreaterThan(0);
    const [crown] = areas({ sight: 'sun', preset: 'corona' }, 50);
    expect(width(crown)).toBeGreaterThan(150);
    expect(areas({ sight: 'ground', gaze: 'floor' }, 22)).toHaveLength(0);
  });

  it('is passed on only when something has moved', () => {
    const { areas, setObstacles, room, stop } = build();
    areas({ preset: 'track' }, 50);
    areas({ preset: 'track' }, 50);
    expect(setObstacles).toHaveBeenCalledTimes(1);
    areas({ sight: 'ground' }, 50);
    expect(setObstacles).toHaveBeenCalledTimes(2);
    room.dispose();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
