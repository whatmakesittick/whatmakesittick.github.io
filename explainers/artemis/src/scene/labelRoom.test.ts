import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MAX_SHIFT_PX } from '@core/scene/labelLayout';
import type { Rect } from '@core/scene/labelLayout';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState } from '../ids';
import { EARTH_RADIUS_KM, FLIGHT, secondsAt, skyAt } from '../model';
import { FAR } from './constants';
import { LabelRoom } from './labelRoom';

const SIZE: ViewportSize = { width: 400, height: 300, safe: NO_SAFE_AREA };
const AHEAD = -10;

function marker(x: number, z = AHEAD): Object3D {
  const anchor = new Object3D();
  anchor.position.set(x, 0, z);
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
  const camera = new PerspectiveCamera(40, SIZE.width / SIZE.height, 0.1, 2 * FAR.m);
  camera.updateMatrixWorld();
  const update = (seen?: Pick<AssemblyState, 'view' | 'sky'>) => {
    room.update(camera, seen);
    return setObstacles.mock.lastCall?.[0] ?? [];
  };
  return { room, camera, wanted, covered, stop, setObstacles, update };
}

describe('the room round the markers', () => {
  it('is a small box on every marker that shows', () => {
    const { update } = build(new Map([['orion', marker(0)]]));
    expect(update()).toEqual([{ left: 195, right: 205, top: 145, bottom: 155 }]);
  });

  it('leaves out what is not wanted, covered, hidden or behind the camera', () => {
    const hidden = marker(1);
    hidden.visible = false;
    const { wanted, covered, update } = build(
      new Map([
        ['orion', marker(0)],
        ['coreStage', marker(1)],
        ['boosters', marker(2)],
        ['cabin', hidden],
        ['earth', marker(0, -AHEAD)],
      ]),
    );
    expect(update()).toHaveLength(3);
    wanted.delete('coreStage');
    covered.add('boosters');
    expect(update()).toHaveLength(1);
  });

  it('holds the small Earth and the rim where it sets, while it has a name', () => {
    const { camera, wanted, update } = build(new Map([['earth', marker(0)]]));
    const sky = skyAt(secondsAt(70.8, FLIGHT), FLIGHT);
    camera.lookAt(...sky.earth);
    camera.updateMatrixWorld();
    const [, earth, rim] = update({ view: 'moon', sky });
    expect((earth.left + earth.right) / 2).toBeCloseTo(SIZE.width / 2);
    expect((earth.top + earth.bottom) / 2).toBeCloseTo(SIZE.height / 2);
    const half = Math.atan(((earth.bottom - earth.top) / SIZE.height) * Math.tan(Math.PI / 9));
    expect(Math.sin(half) * sky.radiusKm).toBeCloseTo(EARTH_RADIUS_KM);
    expect(rim.right).toBeLessThan(earth.left);
    expect(rim.bottom - rim.top).toBeGreaterThan(2 * MAX_SHIFT_PX);
    expect(update({ view: 'orbit', sky })).toHaveLength(1);
    wanted.delete('earth');
    expect(update({ view: 'moon', sky })).toHaveLength(0);
  });

  it('is passed on only when a marker has moved', () => {
    const orion = marker(0);
    const { update, setObstacles } = build(new Map([['orion', orion]]));
    update();
    orion.position.x += 0.01;
    orion.updateMatrixWorld();
    update();
    expect(setObstacles).toHaveBeenCalledTimes(1);
    orion.position.x += 1;
    orion.updateMatrixWorld();
    update();
    expect(setObstacles).toHaveBeenCalledTimes(2);
  });

  it('stops watching the size at the end', () => {
    const { room, stop } = build(new Map());
    room.dispose();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
