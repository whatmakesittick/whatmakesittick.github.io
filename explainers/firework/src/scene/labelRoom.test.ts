import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import type { AreaShape, PresetId } from '../ids';
import { heightAt } from '../model/flight';
import { pairPlace } from '../model/geometry';
import { createAssemblyState, createFireworkStore, viewOf } from '../state';
import { LabelRoom, drawnAreas } from './labelRoom';
import type { Picture } from './presentLabels';

const PHONE = { width: 390, height: 420 };
const DESKTOP = { width: 1440, height: 900 };
const DISTANCE = 480;

function pictureOf(preset: PresetId, shape: AreaShape): Picture {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  const state = store.getState();
  return { view: viewOf(state), state: createAssemblyState(state), shape };
}

function roomOn({ width, height }: typeof PHONE) {
  const [x, y] = pairPlace('wide');
  const camera = new PerspectiveCamera(45, width / height);
  camera.position.set(x, y + heightAt(pictureOf('pattern', 'wide').state.fuse), DISTANCE);
  camera.updateMatrixWorld();
  const setObstacles = vi.fn<(areas: readonly Rect[]) => void>();
  const onResize = (listener: (size: typeof PHONE) => void) => {
    listener({ width, height });
    return () => {};
  };
  const shell = { labels: { setObstacles }, rig: { camera }, viewport: { onResize } };
  return { room: new LabelRoom(shell as unknown as SceneShell), setObstacles };
}

describe('room for the labels', () => {
  it('covers a disc with strips that follow its edge', () => {
    const strips = drawnAreas({ x: 100, y: 100, radius: 50, lid: false });
    expect(strips[0].top).toBe(50);
    expect(strips.at(-1)?.bottom).toBe(150);
    expect(Math.min(...strips.map(({ left }) => left))).toBe(50);
    expect(strips[0].left).toBeGreaterThan(60);
  });

  it('leaves one line of labels between the star and the closed space above it', () => {
    const [lid, ...strips] = drawnAreas({ x: 100, y: 100, radius: 50, lid: true });
    expect(strips[0].top - lid.bottom).toBe(40);
  });

  it('keeps the labels off the shell beside the burst on a phone', () => {
    const { room, setObstacles } = roomOn(PHONE);
    room.keepClear(pictureOf('pattern', 'wide'));
    const strips = setObstacles.mock.lastCall?.[0] ?? [];
    const middle = (strips[0].top + (strips.at(-1)?.bottom ?? 0)) / 2;
    expect(middle).toBeCloseTo(PHONE.height / 2);
    room.keepClear(pictureOf('pattern', 'wide'));
    expect(setObstacles).toHaveBeenCalledTimes(1);
    room.keepClear(pictureOf('box', 'wide'));
    expect(setObstacles).toHaveBeenLastCalledWith([]);
  });

  it('leaves the labels alone in a tall area and on a large stage', () => {
    const phone = roomOn(PHONE);
    phone.room.keepClear(pictureOf('pattern', 'tall'));
    phone.room.keepClear(null);
    expect(phone.setObstacles).not.toHaveBeenCalled();
    const desktop = roomOn(DESKTOP);
    desktop.room.keepClear(pictureOf('pattern', 'wide'));
    expect(desktop.setObstacles).not.toHaveBeenCalled();
  });
});
