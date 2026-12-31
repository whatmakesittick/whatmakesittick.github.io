import { describe, expect, it } from 'vitest';
import { VENT_IDS } from '../ids';
import type { VentId } from '../ids';
import { minutesAt, unitAt } from './clock';
import { DOME_M, OVERFLOWS, isSpilling, ventAt } from './overflow';

function ventOf(vent: VentId, minutes: number) {
  return ventAt(vent, unitAt(minutes), minutes);
}

describe('overflow', () => {
  it('lists the logged spills in order', () => {
    VENT_IDS.forEach((vent) => {
      const edges = OVERFLOWS[vent].flat();
      expect(edges).toEqual(edges.toSorted((a, b) => a - b));
    });
  });

  it('wells up, spills and drains back', () => {
    expect(ventOf('north', -1280).domeM).toBe(0);
    expect(ventOf('north', -1272).domeM).toBeGreaterThan(0);
    expect(ventOf('north', -1265)).toMatchObject({ domeM: DOME_M, spill: 1 });
    expect(ventOf('south', -1265).spill).toBe(0);
    expect(ventOf('north', -1258)).toMatchObject({ domeM: 0, spill: 0 });
    expect([-1300, -1265, 100].map(isSpilling)).toEqual([false, true, false]);
  });

  it('gives way to the fountain', () => {
    expect(ventOf('north', -5).domeM).toBe(0);
    expect(ventOf('south', 60)).toMatchObject({ domeM: 0, spill: 0, glow: 1, flame: 0 });
  });

  it('lights gas flames after the stop and closes the loop', () => {
    expect(ventAt('south', 94, minutesAt(94)).flame).toBe(1);
    VENT_IDS.forEach((vent) => {
      const [first, last] = [0, 100].map((unit) => ventAt(vent, unit, minutesAt(unit)));
      expect(last).toEqual(first);
    });
  });
});
