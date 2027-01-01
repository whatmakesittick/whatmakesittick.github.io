import { describe, expect, it } from 'vitest';
import { curvedUnevenly } from './curve';

describe('a curve through points at uneven distances', () => {
  it('passes through the two points in the middle', () => {
    expect(curvedUnevenly([0, 4, 5, 9], [4, 1, 4], 0)).toBe(4);
    expect(curvedUnevenly([0, 4, 5, 9], [4, 1, 4], 1)).toBe(5);
  });

  it('runs evenly along a straight line', () => {
    expect(curvedUnevenly([0, 4, 5, 9], [4, 1, 4], 0.25)).toBeCloseTo(4.25);
  });

  it('never runs back in a short step after a long one', () => {
    const places = Array.from({ length: 21 }, (_, step) =>
      curvedUnevenly([0, 4, 4.1, 4.2], [4, 0.1, 0.1], step / 20),
    );
    places.slice(1).forEach((place, at) => expect(place).toBeGreaterThan(places[at]));
  });
});
