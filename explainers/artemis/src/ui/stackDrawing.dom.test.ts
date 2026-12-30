import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import {
  BOOSTER,
  CORE,
  FLIGHT,
  FULL_MASS,
  KEPT,
  MOMENTS,
  TOWER,
  hollowRadius,
  massAt,
} from '../model';
import { createArtemisStore } from '../state';
import type { ArtemisStore } from '../state';
import { mountGauge } from './mountGauge';
import { mountStack } from './stackDrawing';
import { DRAWING, OUTLINES, STACK_PIECES, TANKS, levelOf, solidOutline, yOf } from './stackShapes';
import type { StackPiece } from './stackShapes';
import { initTestLocale } from './testing';

const ROCKET_METRES = 98;
const NUMBERS = /-?\d+(?:\.\d+)?/g;
const CORNERS = /[ML](-?[\d.]+) (-?[\d.]+)/g;

interface Extent {
  readonly width: number;
  readonly height: number;
}

function extentOf(outline: string): Extent {
  const corners = [...outline.matchAll(CORNERS)].map(([, x, y]) => [Number(x), Number(y)]);
  const [across, along] = [0, 1].map((axis) => corners.map((corner) => corner[axis]));
  return {
    width: Math.max(...across) - Math.min(...across),
    height: Math.max(...along) - Math.min(...along),
  };
}

function shareLeft(outline: string): number {
  const xs = [...outline.matchAll(/([MH])(-?[\d.]+)/g)].map(([, , x]) => Number(x));
  return xs.reduce((sum, x, index) => (index % 2 === 0 ? sum : sum + x - xs[index - 1]), 0);
}

describe('the outlines of the rocket', () => {
  const scale = (yOf(BOOSTER.span[0]) - yOf(TOWER.span[1])) / (TOWER.span[1] - BOOSTER.span[0]);

  it('stand in one scale, as wide and as tall as the real one', () => {
    expect((TOWER.span[1] - BOOSTER.span[0]) / ROCKET_METRES).toBeCloseTo(1, 1);
    const boosters = extentOf(OUTLINES.boosters);
    expect(boosters.height / scale).toBeCloseTo(BOOSTER.span[1] - BOOSTER.span[0], 0);
    expect(extentOf(OUTLINES.core).width / scale).toBeCloseTo(2 * CORE.radius, 1);
    expect(boosters.width / boosters.height).toBeLessThan(0.4);
  });

  it('fit into the drawing', () => {
    STACK_PIECES.forEach((piece) => {
      const corners = [...OUTLINES[piece].matchAll(CORNERS)];
      corners.forEach(([, x, y]) => {
        expect(Number(x)).toBeGreaterThan(0);
        expect(Number(x)).toBeLessThan(DRAWING.width);
        expect(Number(y)).toBeGreaterThan(0);
        expect(Number(y)).toBeLessThan(DRAWING.height);
      });
    });
    expect(OUTLINES.core.match(NUMBERS)?.every((value) => Number.isFinite(Number(value)))).toBe(
      true,
    );
  });

  it('let the tanks run down to the floor and never past the top', () => {
    TANKS.forEach((tank) => {
      const [bottom, top] = tank.span;
      const full = levelOf(tank, FULL_MASS);
      expect(full.y).toBeCloseTo(yOf(top), 1);
      expect(full.y + full.height).toBeCloseTo(yOf(bottom), 1);
      expect(levelOf(tank, { ...FULL_MASS, [tank.holds]: 0 }).height).toBe(0);
    });
  });

  it('let the boosters burn from the inside outwards, to nothing', () => {
    const left = [0, 20, 60, 100, MOMENTS.boosters].map((seconds) =>
      shareLeft(solidOutline(hollowRadius(seconds))),
    );
    left.slice(1).forEach((share, index) => expect(share).toBeLessThan(left[index]));
    expect(left.at(-1)).toBeCloseTo(0, 5);
  });
});

describe('the drawing of the rocket', () => {
  let store: ArtemisStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  const gone = (): StackPiece[] =>
    STACK_PIECES.filter((id) =>
      document.querySelector(`[data-piece="${id}"]`)?.classList.contains('stack__piece--gone'),
    );
  const levels = () =>
    [...document.querySelectorAll('.stack__tank rect')].map((level) =>
      Number(level.getAttribute('height')),
    );

  function mount(): void {
    store = createArtemisStore();
    unmount = mountStack(document.body, store);
  }

  it('is one picture that readers of the page do not hear twice', () => {
    mount();
    const drawing = document.querySelector('svg');
    expect(drawing?.getAttribute('aria-hidden')).toBe('true');
    expect(gone()).toEqual([]);
    unmount();
    expect(document.querySelector('svg')).toBeNull();
  });

  it('loses its parts in the order of the flight', () => {
    mount();
    const lost = [29.9, 30, 39, 45.1, 57.5, 83, 100].map((unit) => {
      store.getState().setPhase(unit);
      return gone().length;
    });
    expect(lost).toEqual([0, 1, 2, 3, 4, 5, 5]);
    expect(gone()).not.toContain('cabin');
  });

  it('keeps every part of the rocket that keeps everything, and empties its tanks', () => {
    mount();
    const [full] = levels();
    store.getState().setStaging('keep');
    [30, 45, 60, 100].forEach((unit) => {
      store.getState().setPhase(unit);
      expect(gone()).toEqual([]);
    });
    expect(levels()[0]).toBeLessThan(full * 0.1);
    store.getState().setStaging('drop');
    store.getState().setPhase(60);
    expect(gone()).toEqual(['boosters', 'core', 'upper', 'tower']);
  });

  it('shows the levels of the mass that the gauge reads', () => {
    mount();
    [FLIGHT, KEPT].forEach((run) => {
      store.getState().setStaging(run === KEPT ? 'keep' : 'drop');
      store.getState().setPhase(36);
      const { parts } = massAt(188 - (188 - 135) / 4, run);
      const [hydrogen] = levels();
      expect(hydrogen).toBeCloseTo(levelOf(TANKS[0], parts).height, 0);
    });
  });

  it('tells its tanks apart when two drawings stand on one page', () => {
    mount();
    const second = mountStack(document.body, store);
    const clips = [...document.querySelectorAll('clipPath')].map(({ id }) => id);
    expect(clips).toHaveLength(2 * TANKS.length);
    expect(new Set(clips).size).toBe(clips.length);
    second();
  });
});

describe('the gauge', () => {
  beforeAll(() => initTestLocale());

  it('keeps room for the longest time and leaves nothing behind', () => {
    const gauge = document.createElement('div');
    const unmount = mountGauge(gauge, createArtemisStore());
    const room = gauge.querySelector('.gauge-stack__room');
    expect(room?.getAttribute('aria-hidden')).toBe('true');
    expect(room?.textContent).toHaveLength(
      t('units.clock.toHours', { hours: '9', minutes: '10' }).length,
    );
    expect(gauge.querySelectorAll('svg')).toHaveLength(1);
    unmount();
    expect(gauge.childElementCount).toBe(0);
  });
});
