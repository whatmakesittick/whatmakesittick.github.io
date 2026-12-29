import { describe, expect, it } from 'vitest';
import { cumulative, inverse, line, pchip } from './curve';

const ROWS = [
  [0, 0, 5],
  [1, 2, 5],
  [3, 3, 1],
  [6, 9, 0],
];

describe('curves', () => {
  it('passes through every point', () => {
    const [first, second] = [pchip(ROWS), pchip(ROWS, 2)];
    ROWS.forEach(([x, y, z]) => {
      expect(first(x)).toBeCloseTo(y, 9);
      expect(second(x)).toBeCloseTo(z, 9);
    });
  });

  it('never turns back between points that rise', () => {
    const curve = pchip(ROWS);
    const values = Array.from({ length: 601 }, (_, index) => curve(index / 100));
    values.slice(1).forEach((value, index) => expect(value).toBeGreaterThanOrEqual(values[index]));
  });

  it('holds its ends', () => {
    expect(pchip(ROWS)(-4)).toBe(0);
    expect(pchip(ROWS)(40)).toBeCloseTo(9, 9);
    expect(
      line([
        [0, 1],
        [2, 5],
      ])(9),
    ).toBe(5);
  });

  it('joins points with straight lines and can run them backwards', () => {
    const nodes = [
      [0, 10],
      [2, 20],
      [4, 80],
    ] as const;
    expect(line(nodes)(1)).toBe(15);
    expect(line(nodes)(3)).toBe(50);
    expect(line(inverse(nodes))(50)).toBe(3);
  });

  it('adds up a rate', () => {
    const total = cumulative((x) => 2 * x, 0, 10, 100);
    expect(total(10)).toBeCloseTo(100, 6);
    expect(total(5)).toBeCloseTo(25, 6);
    expect(total(-1)).toBe(0);
    expect(total(12)).toBeCloseTo(100, 6);
  });
});
