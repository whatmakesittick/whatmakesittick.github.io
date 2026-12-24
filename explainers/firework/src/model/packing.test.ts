import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { Star } from '../ids';
import {
  FIVE_POINTED_STAR,
  FUSE_PATH,
  HEART,
  INNER,
  OUTER,
  PATTERN,
  RING,
  SHEET,
  SHELL_INSIDE,
  SMILEY,
  SPIRAL,
} from './geometry';
import { isFlat, longestBurn, starList } from './packing';
import { starBurn } from './starMotion';

const TOUCHING = 0.96;
const HIDDEN_WITHIN = 3;
const LEAST_SPEED = 23;
const MOST_SPEED = 115;
const FLAT_PACKINGS = PACKING_IDS.filter(isFlat);

function farOut({ place: [x, y] }: Star): number {
  return Math.hypot(x, y);
}

function turnOf({ place: [x, y] }: Star): number {
  return Math.atan2(y, x);
}

function isMirrored(stars: readonly Star[]): boolean {
  return stars.every(({ place: [x, y] }) =>
    stars.some(({ place }) => Math.abs(place[0] + x) < 1e-6 && Math.abs(place[1] - y) < 1e-6),
  );
}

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
    expect(isMirrored(stars)).toBe(true);
  });

  it('draws a smiley with a round face, two eyes and a mouth that turns up', () => {
    const { face, eyes, mouth } = SMILEY;
    const stars = starList('smiley');
    const features = stars.filter(({ palette }) => palette === 'heart');
    const around = stars.filter((star) => !features.includes(star));
    expect(around).toHaveLength(face.count);
    around.forEach((star) => expect(farOut(star)).toBeCloseTo(face.orbit, 6));
    features.forEach((star) => expect(farOut(star)).toBeLessThan(face.orbit - PATTERN.size));
    const above = features.filter(({ place: [, y] }) => y > 0);
    expect(above.map(({ place: [x, y] }) => [x, y])).toEqual([
      [-eyes.apart, eyes.low],
      [-eyes.apart, eyes.high],
      [eyes.apart, eyes.low],
      [eyes.apart, eyes.high],
    ]);
    const smile = features.filter(({ place: [, y] }) => y < 0);
    expect(smile).toHaveLength(mouth.count);
    const [corner, middle] = [smile[0], smile[(mouth.count - 1) / 2]];
    expect(middle.place[0]).toBeCloseTo(0, 6);
    expect(corner.place[1]).toBeGreaterThan(middle.place[1] + PATTERN.size);
    expect(isMirrored(stars)).toBe(true);
  });

  it('draws a star with five equal points and five notches', () => {
    const { points, notch, onEdge } = FIVE_POINTED_STAR;
    const stars = starList('star');
    expect(stars).toHaveLength(2 * points * onEdge);
    const tips = stars.filter((star) => Math.abs(farOut(star) - PATTERN.reach) < 1e-6);
    const notches = stars.filter((star) => Math.abs(farOut(star) - notch) < 1e-6);
    expect(tips).toHaveLength(points);
    expect(notches).toHaveLength(points);
    expect(Math.min(...stars.map(farOut))).toBeCloseTo(notch, 6);
    expect(turnOf(tips[0])).toBeCloseTo(Math.PI / 2, 6);
    expect(isMirrored(stars)).toBe(true);
  });

  it('winds the spiral steadily inward', () => {
    const { count, end, turns } = SPIRAL;
    const stars = starList('spiral');
    expect(stars).toHaveLength(count);
    expect(farOut(stars[0])).toBeCloseTo(PATTERN.reach, 6);
    expect(farOut(stars[count - 1])).toBeCloseTo(end, 6);
    const steps = stars.slice(1).map((star, index) => {
      expect(farOut(star)).toBeLessThan(farOut(stars[index]));
      const step = turnOf(stars[index]) - turnOf(star);
      return step < 0 ? step + 2 * Math.PI : step;
    });
    steps.forEach((step) => expect(step).toBeLessThan(Math.PI / 4));
    expect(steps.reduce((sum, step) => sum + step, 0)).toBeCloseTo(turns * 2 * Math.PI, 6);
  });

  it.each(FLAT_PACKINGS)('lays the %s flat on its sheet and fills it', (packing) => {
    const stars = starList(packing);
    stars.forEach((star) => {
      expect(star.place[2]).toBe(PATTERN.plane);
      expect(farOut(star) + star.size / 2).toBeLessThanOrEqual(SHEET.radius);
    });
    expect(Math.max(...stars.map(farOut))).toBeCloseTo(PATTERN.reach, 6);
  });

  it.each(FLAT_PACKINGS)('sends the stars farther out in the %s off faster', (packing) => {
    const outward = [...starList(packing)].sort((a, b) => farOut(a) - farOut(b));
    outward.slice(1).forEach((star, index) => {
      const nearer = outward[index];
      if (farOut(star) - farOut(nearer) > 1e-6) {
        expect(star.speed).toBeGreaterThan(nearer.speed);
      }
    });
  });

  it('knows the flat patterns from the round ones', () => {
    expect(FLAT_PACKINGS).toEqual(['heart', 'smiley', 'star', 'spiral']);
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
    PACKING_IDS.forEach((packing) => {
      const largest = Math.max(...starList(packing).map(({ size }) => size));
      expect(longestBurn(packing)).toBeCloseTo(starBurn(largest), 6);
    });
    expect(INNER.size).toBeLessThan(OUTER.size);
  });
});
