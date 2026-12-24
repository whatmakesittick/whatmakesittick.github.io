import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { layoutLabels } from '@core/scene/labelLayout';
import type { Rect } from '@core/scene/labelLayout';
import type { SceneShell } from '@core/scene/shell';
import { PACKING_IDS } from '../ids';
import type { AngleId, AreaShape, PackingId, PresetId } from '../ids';
import { heightAt } from '../model/flight';
import { STILLS } from '../model/phases';
import { MM_PER_M, SHELL, starPlace } from '../model/geometry';
import { isFlat, starList } from '../model/packing';
import { burstRadius } from '../model/reading';
import { starPosition } from '../model/starMotion';
import { PRESETS, createAssemblyState, createFireworkStore, viewOf } from '../state';
import { LabelRoom, discStrips } from './labelRoom';
import type { Picture } from './presentLabels';
import { sizeOf, toPixels } from './stages.testkit';

const PHONE = { width: 390, height: 420 };
const DESKTOP = { width: 1660, height: 966 };
const DISTANCE = 480;
const CLOSER = 280;
const CARD: Rect = { left: 10, top: 10, right: 106, bottom: 106 };
const FAR = 1000;
const OUT_OF_SIGHT = 1e4;
const EDGE_CLEAR_PX = 8;
const STRIP_STEP_PX = 2;
const BURST_PHASES = [21, 23, 25.6, 28, 30] as const;

interface Choice {
  phase?: number;
  packing?: PackingId;
  angle?: AngleId;
  view?: { cut: boolean; tint: boolean; labels: boolean };
}

function pictureOf(preset: PresetId, shape: AreaShape, choice: Choice = {}): Picture {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  store.setState({ phase: STILLS[preset], ...choice });
  const state = store.getState();
  return { view: viewOf(state), state: createAssemblyState(state), shape, small: false };
}

function closeUpOf(preset: PresetId, small: boolean, choice: Choice = {}): Picture {
  const { startAt } = PRESETS[preset];
  return { ...pictureOf(preset, 'wide', { phase: startAt, ...choice }), view: 'ride', small };
}

function solid(areas: readonly Rect[]): readonly Rect[] {
  return areas.filter(
    ({ left, right, top, bottom }) =>
      top < bottom && Math.max(-left, right, -top, bottom) < OUT_OF_SIGHT,
  );
}

function hull(areas: readonly Rect[]): Rect {
  return {
    left: Math.min(...areas.map(({ left }) => left)),
    right: Math.max(...areas.map(({ right }) => right)),
    top: Math.min(...areas.map(({ top }) => top)),
    bottom: Math.max(...areas.map(({ bottom }) => bottom)),
  };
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
  const card = { area: CARD, overlays: [] as readonly Rect[] };
  const room = new LabelRoom(shell as unknown as SceneShell, card);
  const areas = () => setObstacles.mock.lastCall?.[0] ?? [];
  const besideShell = (picture: Picture) => {
    camera.position.set(0, picture.state.reading.shell.height, distance / MM_PER_M);
    camera.updateMatrixWorld();
    room.keepClear(picture);
    return hull(solid(areas()));
  };
  return { room, card, camera, setObstacles, areas, besideShell };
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
      const [, ...strips] = solid(setObstacles.mock.lastCall?.[0] ?? []);
      return Math.max(0, ...strips.map(({ left, right }) => right - left));
    };
    const pixels = PHONE.height / 2 / Math.tan(Math.PI / 8) / DISTANCE;
    const { air, packing, reading } = pictureOf('pattern', 'wide').state;
    const { shellSpeed } = reading.burst;
    const radius = burstRadius(packing, reading.burstAge ?? 0, { shellSpeed, air });
    expect(across({}) / (2 * radius * pixels)).toBeCloseTo(1, 1);
    expect(across({ phase: 21 })).toBeLessThan(across({}) / 2);
    expect(across({ angle: 'side' })).toBe(0);
    expect(across({ angle: 'side', packing: 'ball' })).toBeGreaterThan(0);
  });

  it.each(PACKING_IDS.filter(isFlat))(
    'keeps them off every star of the %s in the sky',
    (packing) => {
      const { room, areas, camera } = roomOn(PHONE);
      const size = sizeOf([PHONE.width, PHONE.height], [0, 0]);
      BURST_PHASES.forEach((phase) => {
        const picture = pictureOf('pattern', 'wide', { packing, phase });
        room.keepClear(picture);
        const covered = solid(areas());
        const { air, fuse, reading } = picture.state;
        const { shellSpeed } = reading.burst;
        starList(packing).forEach((star) => {
          const [x, y, z] = starPosition(star, reading.burstAge ?? 0, { shellSpeed, air });
          const [across, down] = toPixels(new Vector3(x, y + heightAt(fuse), z), camera, size);
          const gaps = covered.map(({ left, right, top, bottom }) =>
            Math.max(left - across, across - right, top - down, down - bottom),
          );
          expect(Math.min(...gaps), `${phase}`).toBeLessThan(STRIP_STEP_PX);
        });
      });
    },
  );

  it('keeps the labels off the whole shell and its fuse on a phone', () => {
    const { besideShell } = roomOn(PHONE);
    const pixels = PHONE.height / 2 / Math.tan(Math.PI / 8) / DISTANCE;
    PACKING_IDS.forEach((packing) => {
      const { left, right, top, bottom } = besideShell(closeUpOf('pattern', true, { packing }));
      const radius = (right - left) / 2;
      expect((left + right) / 2).toBeCloseTo(PHONE.width / 2);
      expect(radius / (SHELL.radius * pixels)).toBeCloseTo(1, 1);
      expect(PHONE.height / 2 - top).toBeCloseTo(radius, 0);
      expect(bottom - PHONE.height / 2).toBeGreaterThan(radius + 10);
    });
  });

  it('keeps them off the fuse and the lower stars of a flat pattern on a large stage', () => {
    PACKING_IDS.forEach((packing) => {
      const { areas, besideShell } = roomOn(DESKTOP);
      const { top, bottom } = besideShell(closeUpOf('pattern', false, { packing }));
      expect(solid(areas()).length > 1).toBe(isFlat(packing));
      if (!isFlat(packing)) return;
      expect(top).toBeGreaterThan(DESKTOP.height * 0.45);
      expect(bottom).toBeGreaterThan(DESKTOP.height * 0.6);
    });
  });

  it('turns the stars with the shell', () => {
    const { besideShell } = roomOn(DESKTOP);
    const front = besideShell(closeUpOf('pattern', false));
    const side = besideShell(closeUpOf('pattern', false, { angle: 'side' }));
    expect(side.right - side.left).toBeLessThan((front.right - front.left) / 3);
    expect(side.bottom).toBeCloseTo(front.bottom, -1);
  });

  it('keeps the upper stars free as well from the side, where the paper shows above them', () => {
    const { besideShell } = roomOn(DESKTOP);
    const front = besideShell(closeUpOf('pattern', false));
    const side = besideShell(closeUpOf('pattern', false, { angle: 'side' }));
    expect(front.top).toBeGreaterThan(DESKTOP.height * 0.45);
    expect(side.top).toBeLessThan(DESKTOP.height * 0.45);
  });

  it('keeps the name of the burst away from the edges of the stage', () => {
    const { room, areas } = roomOn(PHONE);
    room.keepClear(pictureOf('pattern', 'wide', { angle: 'side' }));
    const { width, height } = PHONE;
    const bounds = { width, height, bottomInset: 95, keepOut: areas() };
    const label = { id: 'stars', width: 49, height: 24, preferred: 'right' } as const;
    const shown = Array.from({ length: width }, (_, x) => ({ x, y: 30 + x / 4 })).flatMap(
      (anchor) => {
        const { side, shift, hidden } = layoutLabels([{ ...label, anchor }], bounds).get('stars')!;
        const left = side === 'right' ? anchor.x + 28 : anchor.x - 28 - label.width;
        return hidden ? [] : [{ left, top: anchor.y - 18 + shift - label.height / 2 }];
      },
    );
    expect(shown.length).toBeGreaterThan(width * 0.9);
    expect(Math.min(...shown.flatMap(({ left, top }) => [left, top]))).toBeGreaterThanOrEqual(
      EDGE_CLEAR_PX,
    );
    expect(Math.max(...shown.map(({ left }) => left + label.width))).toBeLessThanOrEqual(
      width - EDGE_CLEAR_PX,
    );
  });

  it('leaves the labels of a closed shell and of the other chapters alone', () => {
    const { room, setObstacles } = roomOn(PHONE);
    const closed = { cut: false, tint: true, labels: true };
    room.keepClear(closeUpOf('pattern', true, { view: closed }));
    room.keepClear(closeUpOf('fuse', true));
    room.keepClear(closeUpOf('round', true));
    expect(setObstacles).not.toHaveBeenCalled();
  });

  it('always finds a label its place beside an obstacle, whatever the rounding', () => {
    const { room, card, areas } = roomOn(PHONE);
    card.area = { left: 0, right: FAR, top: 100, bottom: 130 };
    card.overlays = [{ left: 0, right: FAR, top: 0, bottom: 54 }];
    room.keepClear(pictureOf('pattern', 'wide', { angle: 'side' }));
    const keepOut = [...card.overlays, ...areas()];
    const hidden = Array.from({ length: 100 }, (_, step) => {
      const anchor = { x: 100, y: 118 + step / 100 };
      const label = { id: 'stars', anchor, width: 60, height: 23.6, preferred: 'right' } as const;
      const bounds = { width: FAR, height: 420, bottomInset: 95, keepOut };
      return layoutLabels([label], bounds).get('stars')?.hidden;
    });
    expect(hidden).not.toContain(true);
  });
});
