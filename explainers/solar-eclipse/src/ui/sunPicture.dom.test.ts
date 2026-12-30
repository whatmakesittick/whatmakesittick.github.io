import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEclipseStore, seenSun } from '../state';
import type { EclipseStore, EclipseStoreState } from '../state';
import { SUN_RADIUS, mountSunPicture } from './sunPicture';

const MIDDLE = 50;

describe('the picture of the Sun', () => {
  let store: EclipseStore;
  let unmount: () => void;

  beforeEach(() => {
    store = createEclipseStore();
    unmount = mountSunPicture(document.body, store);
  });
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  const act = (change: (state: EclipseStoreState) => void) => change(store.getState());
  const part = (name: string) => {
    const element = document.querySelector<SVGElement>(`[data-sun="${name}"]`);
    if (!element) throw new Error(`No ${name}`);
    return element;
  };
  const discs = () => {
    const [corona, sun, moon] = part('up').querySelectorAll(':scope > circle');
    const of = (disc: Element) => ['cx', 'cy', 'r'].map((name) => Number(disc.getAttribute(name)));
    return { corona: corona as SVGElement, sun: of(sun), moon: of(moon) };
  };
  const lastLight = () => Number(part('last').getAttribute('opacity'));

  it('has the Moon where the model has it, in every sight', () => {
    (['space', 'ground', 'sun'] as const).forEach((sight) => {
      act((state) => state.setSight(sight));
      [22, 33, 41, 50, 62].forEach((unit) => {
        act((state) => state.setPhase(unit));
        const { offset, ratio } = seenSun(store.getState());
        const { sun, moon } = discs();
        expect(sun).toEqual([MIDDLE, MIDDLE, SUN_RADIUS]);
        expect(moon[0]).toBeCloseTo(MIDDLE + offset[0] * SUN_RADIUS);
        expect(moon[1]).toBeCloseTo(MIDDLE - offset[1] * SUN_RADIUS);
        expect(moon[2]).toBeCloseTo(ratio * SUN_RADIUS);
      });
    });
  });

  it('brings the corona up with the last spark, and all of it in the dark', () => {
    const seen = (unit: number) => {
      act((state) => state.setPhase(unit));
      return [Number(discs().corona.getAttribute('opacity')), Math.round(lastLight())];
    };
    act((state) => state.setSight('sun'));
    expect(seen(27)).toEqual([0, 0]);
    expect(seen(40.5)).toEqual([0.6, 1]);
    expect(seen(41.2)).toEqual([1, 0]);
    act((state) => state.setMoon(383_000));
    expect(seen(50)[0]).toBe(0);
  });

  it('puts the spark on the edge of the Sun that is still free', () => {
    act((state) => state.setMoment('diamond'));
    const [x, y] = (
      part('last')
        .getAttribute('transform')
        ?.match(/-?[\d.]+/g) ?? []
    ).map(Number);
    const { moon } = discs();
    expect(Math.hypot(x - MIDDLE, y - MIDDLE)).toBeCloseTo(SUN_RADIUS);
    expect(Math.hypot(x - moon[0], y - moon[1])).toBeGreaterThan(moon[2] - 0.1);
  });

  it('shows the marker, and the horizon when the Sun is down', () => {
    act((state) => state.setProbe(3500));
    expect(discs().moon[2]).toBeGreaterThan(SUN_RADIUS);
    act((state) => state.setTrack('last'));
    act((state) => state.setPlace('mecca'));
    expect([part('up').style.display, part('down').style.display]).toEqual(['none', '']);
    act((state) => state.setPlace('leon'));
    expect([part('up').style.display, part('down').style.display]).toEqual(['', 'none']);
  });

  it('shows the whole Sun and no Moon when the shadow misses', () => {
    act((state) => state.setMonth(0));
    expect(part('down').style.display).toBe('none');
    const { moon } = discs();
    expect(MIDDLE - moon[1] - moon[2]).toBeGreaterThan(MIDDLE);
    expect(lastLight()).toBe(0);
  });

  it('is a picture beside the words, and leaves nothing behind', () => {
    expect(document.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    unmount();
    expect(document.body.childElementCount).toBe(0);
  });
});
