import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CYCLE, DEEPEST_NT, secondsAt } from '../model';
import { createAuroraStore } from '../state';
import type { AuroraStore } from '../state';
import { mountMagnetTrace, placeOnTrace } from './magnetTrace';
import { initTestLocale } from './testing';

describe('the trace of the magnetometer', () => {
  let store: AuroraStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => unmount());

  const path = (name: string) =>
    document.querySelector(`.magnet-trace__${name}`)?.getAttribute('d') ?? '';
  const now = () => {
    const [across, down] = path('now').replace(/^M/, '').replace(/h0$/, '').split(' ').map(Number);
    return { across, down };
  };
  const mount = () => {
    store = createAuroraStore();
    unmount = mountMagnetTrace(document.body, store);
  };

  it('keeps the whole night inside the picture', () => {
    [0, CYCLE].forEach((unit) =>
      [0, DEEPEST_NT].forEach((nanotesla) => {
        const [across, down] = placeOnTrace([secondsAt(unit), nanotesla]);
        expect(across).toBeGreaterThan(0);
        expect(across).toBeLessThan(160);
        expect(down).toBeGreaterThan(0);
        expect(down).toBeLessThan(72);
      }),
    );
  });

  it('moves its dot to the right, and down in the breakup', () => {
    mount();
    const dots = [10, 40, 62].map((unit) => {
      store.getState().setPhase(unit);
      return now();
    });
    expect(dots[1].across).toBeGreaterThan(dots[0].across);
    expect(dots[2].across).toBeGreaterThan(dots[1].across);
    expect(dots[2].down).toBeGreaterThan(dots[0].down + 10);
    expect(path('past')).toContain(`${dots[2].across.toFixed(2)} ${dots[2].down.toFixed(2)}`);
  });

  it('has no moments to mark in a calm night', () => {
    mount();
    const marks = () => document.querySelector('.magnet-trace g')?.getAttribute('visibility');
    expect(marks()).toBeNull();
    const south = path('night');
    store.getState().setImf('north');
    expect(marks()).toBe('hidden');
    expect(path('night')).not.toBe(south);
  });

  it('is hidden from the reader of the numbers, and goes for good', () => {
    mount();
    expect(document.querySelector('.magnet-trace')?.getAttribute('aria-hidden')).toBe('true');
    unmount();
    expect(document.body.childElementCount).toBe(0);
  });
});
