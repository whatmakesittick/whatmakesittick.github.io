import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { Star } from '../ids';
import { FUSE_PATH, HEART, INNER, OUTER, RING, SHELL_INSIDE } from './geometry';
import { isFlat, longestBurn, starList } from './packing';

const TOUCHING = 0.96;
const HIDDEN_WITHIN = 3;
const LEAST_SPEED = 23;
const MOST_SPEED = 115;

function gap(a: Star, b: Star): number {
  return Math.hypot(...a.place.map((value, axis) => value - b.place[axis]));
}

type Seen = readonly [across: number, up: number];

function hiddenShare(seen: readonly Seen[]): number {
  const hidden = seen.filter(([x, y], index) =>
    seen.some(([a, b], other) => other !== index && Math.hypot(a - x, b - y) < HIDDEN_WITHIN),
  );
  return hidden.length / seen.length;
}

describe('packing', () => {
  it('packs about two hundred stars into the ball', () => {
    expect(starList('ball').length).toBeGreaterThanOrEqual(185);
    expect(starList('ball').length).toBeLessThanOrEqual(215);
    expect(starList('double').length).toBeGreaterThan(starList('ball').length);
    expect(starList('ring').filter(({ layer }) => layer === 'pattern')).toHaveLength(RING.count);
    expect(starList('heart')).toHaveLength(HEART.count);
  });

  it('keeps every star inside the case and off its neighbours', () => {
    PACKING_IDS.forEach((packing) => {
      const stars = starList(packing);
      stars.forEach((star, index) => {
        expect(Math.hypot(...star.place) + star.size / 2).toBeLessThanOrEqual(SHELL_INSIDE);
        stars.slice(index + 1).forEach((other) => {
          expect(gap(star, other)).toBeGreaterThan(((star.size + other.size) / 2) * TOUCHING);
        });
      });
    });
  });

  it('leaves room for the fuse in both balls', () => {
    starList('double')
      .filter(({ place: [, y] }) => y < 0)
      .forEach(({ place: [x, , z], size }) => {
        expect(Math.hypot(x, z)).toBeGreaterThanOrEqual((size + FUSE_PATH.width) / 2 - 0.1);
      });
  });

  it('puts one row of the ball on the cut', () => {
    const onCut = starList('ball').filter(({ place }) => place[2] === 0);
    expect(onCut.length).toBeGreaterThan(20);
  });

  it('keeps the stars of the ball from hiding each other', () => {
    const places = starList('ball').map(({ place }) => place);
    const fromTheFront = places.map(([x, y]): Seen => [x, y]);
    const fromTheSide = places.map(([, y, z]): Seen => [z, y]);
    expect(hiddenShare(fromTheFront)).toBeLessThan(0.2);
    expect(hiddenShare(fromTheSide)).toBeLessThan(0.4);
  });

  it('draws a heart with its tip down, the same on both sides', () => {
    const stars = starList('heart');
    const lowest = stars.reduce((low, star) => (star.place[1] < low.place[1] ? star : low));
    expect(lowest.place[0]).toBeCloseTo(0, 6);
    expect(Math.max(...stars.map(({ place }) => Math.abs(place[0])))).toBeGreaterThan(40);
    stars.forEach(({ place: [x, y, z] }) => {
      expect(z).toBe(HEART.plane);
      const mirrored = stars.some(
        ({ place }) => Math.abs(place[0] + x) < 1e-6 && Math.abs(place[1] - y) < 1e-6,
      );
      expect(mirrored).toBe(true);
    });
    expect(isFlat('heart')).toBe(true);
    expect(isFlat('ball')).toBe(false);
  });

  it('throws every star outward, all within the published range', () => {
    PACKING_IDS.flatMap((packing) => starList(packing)).forEach(({ place, direction, speed }) => {
      const far = Math.hypot(...place);
      direction.forEach((value, axis) => expect(value).toBeCloseTo(place[axis] / far, 9));
      expect(speed).toBeGreaterThan(LEAST_SPEED);
      expect(speed).toBeLessThanOrEqual(MOST_SPEED);
    });
  });

  it('hands the shell and the burst the same frozen list', () => {
    PACKING_IDS.forEach((packing) => {
      expect(starList(packing)).toBe(starList(packing));
      expect(Object.isFrozen(starList(packing))).toBe(true);
      expect(starList(packing).map(({ id }) => id)).toEqual(starList(packing).map((_, id) => id));
    });
  });

  it('burns the largest stars longest', () => {
    expect(longestBurn('ball')).toBeCloseTo(2.4, 6);
    expect(longestBurn('heart')).toBeLessThan(longestBurn('ball'));
    expect(INNER.size).toBeLessThan(OUTER.size);
  });
});
