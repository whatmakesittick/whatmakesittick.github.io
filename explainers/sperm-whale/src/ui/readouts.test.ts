import { beforeAll, describe, expect, it } from 'vitest';
import { MOMENTS } from '../model';
import { createWhaleStore } from '../state';
import type { WhaleStoreState } from '../state';
import { WHALE_READOUTS } from './readouts';
import { initTestLocale } from './testing';

function state(phase: number): WhaleStoreState {
  return { ...createWhaleStore().getState(), phase };
}

function values(phase: number): string[] {
  return WHALE_READOUTS.map((row) => row.value(state(phase)));
}

describe('gauge rows', () => {
  beforeAll(() => initTestLocale());

  it('lists the five rows in order', () => {
    expect(WHALE_READOUTS.map((row) => row.id)).toEqual([
      'depth',
      'pressure',
      'air',
      'diveTime',
      'sound',
    ]);
  });

  it('changes depth, pressure, air and dive time between the start and the middle', () => {
    const start = values(0);
    const middle = values(MOMENTS.deepest);
    [0, 1, 2, 3].forEach((index) => expect(middle[index]).not.toBe(start[index]));
  });

  it('is a pure function of the scrubber', () => {
    expect(values(MOMENTS.deepest)).toEqual(values(MOMENTS.deepest));
  });

  it('fills the meters from nothing at the surface to full at the deepest point', () => {
    const [depth, pressure] = WHALE_READOUTS;
    expect(depth.meter?.share(state(0))).toBe(0);
    expect(depth.meter?.share(state(MOMENTS.deepest))).toBeGreaterThan(0.99);
    expect(pressure.meter?.share(state(MOMENTS.deepest))).toBeGreaterThan(0.95);
  });
});
