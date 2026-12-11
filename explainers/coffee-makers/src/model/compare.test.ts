import { describe, expect, it } from 'vitest';
import { MACHINE_IDS } from '../ids';
import { COMPARE_ROW_IDS, COMPARISON } from './compare';

describe('COMPARISON', () => {
  it('has every row for every machine', () => {
    MACHINE_IDS.forEach((machine) => {
      expect(Object.keys(COMPARISON[machine])).toEqual([...COMPARE_ROW_IDS]);
    });
  });

  it('gives the brew times of the page', () => {
    expect(COMPARISON.moka.time.values.minutes).toBe(5);
    expect(COMPARISON.drip.time.values.minutes).toBe(8);
    expect(COMPARISON.espresso.time.values).toEqual({ min: 25, max: 32 });
  });
});
