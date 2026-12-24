import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import type { AngleId, AreaShape, PackingId, PresetId } from '../ids';
import { heightAt } from '../model/flight';
import { STILLS } from '../model/phases';
import { starPlace } from '../model/geometry';
import { createAssemblyState, createFireworkStore, viewOf } from '../state';
import { LabelRoom, discStrips } from './labelRoom';
import type { Picture } from './presentLabels';

const PHONE = { width: 390, height: 420 };
const DESKTOP = { width: 1660, height: 966 };
const DISTANCE = 480;
const CLOSER = 280;
const CARD: Rect = { left: 10, top: 10, right: 106, bottom: 106 };

interface Choice {
  phase?: number;
  packing?: PackingId;
  angle?: AngleId;
}

function pictureOf(preset: PresetId, shape: AreaShape, choice: Choice = {}): Picture {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  store.setState({ phase: STILLS[preset], ...choice });
  const state = store.getState();
  return { view: viewOf(state), state: createAssemblyState(state), shape };
}

function roomOn({ width, height }: typeof PHONE, distance = DISTANCE) {
  const [x, y, z] = starPlace('wide');
  const camera = new PerspectiveCamera(45, width / height);
  camera.position.set(x, y + heightAt(pictureOf('star', 'wide').state.fuse), z + distance);
  camera.updateMatrixWorld();
  const setObstacles = vi.fn<(areas: readonly Rect[]) => void>();
  const onResize = (listener: (size: typeof PHONE) => void) => {
    listener({ width, height });
    return () => {};
  };
  const shell = { labels: { setObstacles }, rig: { camera }, viewport: { onResize } };
  const card = { area: CARD };
  return { room: new LabelRoom(shell as unknown as SceneShell, card), card, setObstacles };
}

describe('room for the labels', () => {
  it('covers a disc with strips that follow its edge', () => {
    const strips = discStrips({ x: 100, y: 100, radius: 50 });
    expect(strips[0].top).toBe(50);
    expect(strips.at(-1)?.bottom).toBe(150);
    expect(Math.min(...strips.map(({ left }) => left))).toBe(50);
    expect(strips[0].left).toBeGreaterThan(60);
  });

  it('keeps the labels off the star beside the burst on a phone, but for one line above', () => {
    const { room, setObstacles } = roomOn(PHONE);
    room.keepClear(pictureOf('star', 'wide'));
    const [lid, ...strips] = setObstacles.mock.lastCall?.[0] ?? [];
    const middle = (strips[0].top + (strips.at(-1)?.bottom ?? 0)) / 2;
    expect(middle).toBeCloseTo(PHONE.height / 2);
    expect(strips[0].top - lid.bottom).toBeCloseTo(40);
    room.keepClear(pictureOf('star', 'wide'));
    expect(setObstacles).toHaveBeenCalledTimes(1);
    room.keepClear(pictureOf('box', 'wide'));
    expect(setObstacles).toHaveBeenLastCalledWith([]);
  });

  it('leaves the labels alone in a tall area and beside a star drawn large', () => {
    const phone = roomOn(PHONE);
    phone.room.keepClear(pictureOf('star', 'tall'));
    phone.room.keepClear(null);
    expect(phone.setObstacles).not.toHaveBeenCalled();
    const desktop = roomOn(DESKTOP, CLOSER);
    desktop.room.keepClear(pictureOf('star', 'wide'));
    expect(desktop.setObstacles).not.toHaveBeenCalled();
  });

  it.each(['tall', 'wide'] as const)('keeps the labels off the card in a %s area', (shape) => {
    const { room, card, setObstacles } = roomOn(PHONE);
    const first = () => setObstacles.mock.lastCall?.[0][0];
    room.keepClear(pictureOf('round', shape));
    expect(setObstacles).not.toHaveBeenCalled();
    room.keepClear(pictureOf('pattern', shape));
    room.keepClear(pictureOf('pattern', shape));
    expect(setObstacles).toHaveBeenCalledOnce();
    expect(first()).toEqual(CARD);
    card.area = { ...CARD, bottom: 130 };
    room.keepClear(pictureOf('pattern', shape));
    expect(first()).toEqual(card.area);
    room.keepClear(pictureOf('round', shape));
    expect(setObstacles).toHaveBeenLastCalledWith([]);
  });

  it('keeps the labels off the burst beside the card, as large as it is at the moment', () => {
    const { room, setObstacles } = roomOn(PHONE);
    const across = (choice: Choice) => {
      room.keepClear(pictureOf('pattern', 'wide', choice));
      const [, ...strips] = setObstacles.mock.lastCall?.[0] ?? [];
      return Math.max(0, ...strips.map(({ left, right }) => right - left));
    };
    const pixels = PHONE.height / 2 / Math.tan(Math.PI / 8) / DISTANCE;
    const { width } = pictureOf('pattern', 'wide').state.reading.burst;
    expect(across({}) / (width * pixels)).toBeCloseTo(1, 1);
    expect(across({ phase: 21 })).toBeLessThan(across({}) / 2);
    expect(across({ angle: 'side' })).toBe(0);
    expect(across({ angle: 'side', packing: 'ball' })).toBeGreaterThan(0);
  });
});
