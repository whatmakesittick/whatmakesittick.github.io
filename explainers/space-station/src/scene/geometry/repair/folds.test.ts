import { describe, expect, it } from 'vitest';
import { foldField, sampleField } from './folds';
import type { FoldStyle } from './folds';

const STYLE: FoldStyle = {
  seed: 4,
  count: 20,
  length: [0.2, 0.6],
  reach: [0.05, 0.1],
  height: [0.001, 0.004],
  crest: 0.005,
  heading: 0,
  spread: 1,
  bend: 0.05,
  dents: 0,
};
const SIZE = 64;

describe('foldField', () => {
  it('draws the same folds for the same seed', () => {
    expect(foldField(SIZE, [STYLE]).data).toEqual(foldField(SIZE, [STYLE]).data);
  });

  it('only raises the cloth when no fold is a dent', () => {
    const { data } = foldField(SIZE, [STYLE]);
    expect(Math.min(...data)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...data)).toBeGreaterThan(STYLE.height[0]);
  });
});

describe('sampleField', () => {
  it('repeats without a seam', () => {
    const field = foldField(SIZE, [STYLE]);
    expect(sampleField(field, 0.2, 0.7)).toBeCloseTo(sampleField(field, 3.2, -1.3), 6);
    expect(sampleField(field, 0.99999, 0.4)).toBeCloseTo(sampleField(field, 0, 0.4), 4);
  });
});
