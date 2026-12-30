import { describe, expect, it } from 'vitest';
import { TRACK_IDS } from '../ids';
import { EVENTS } from './months';
import { fixedPoint, spotAt, spotSpeed } from './shadow';
import type { Site } from './shadow';
import { TRACK_FACTS, trackOf } from './track';

const EARTH_KM = 6378.137;

function between(a: Site, b: Site): number {
  const [from, to] = [fixedPoint(a), fixedPoint(b)];
  return Math.hypot(...from.map((value, index) => value - to[index])) * EARTH_KM;
}

describe('trackOf', () => {
  it('is about 15,200 km long and about 250 km wide in 2027', () => {
    const { middle, north, south } = trackOf('aug2');
    const length = middle
      .slice(1)
      .reduce((total, site, index) => total + between(site, middle[index]), 0);
    expect(Math.abs(length - 15_200)).toBeLessThan(150);
    north.slice(100, 500).forEach((site, index) => {
      const width = between(site, south[index + 100]);
      expect(width).toBeGreaterThan(200);
      expect(width).toBeLessThan(280);
    });
  });

  it('starts in the Atlantic and ends in the Indian Ocean', () => {
    const { middle } = trackOf('aug2');
    const [from, to] = [middle[0], middle[middle.length - 1]];
    expect(between(from, { latitude: 27.97, longitude: -44.48 })).toBeLessThan(60);
    expect(between(to, { latitude: -12.48, longitude: 90.45 })).toBeLessThan(60);
  });

  it('reaches Mallorca in 2026', () => {
    const { middle } = trackOf('last');
    const { latitude, longitude } = middle[middle.length - 1];
    expect(longitude).toBeGreaterThan(4);
    expect(Math.abs(latitude - 39)).toBeLessThan(1);
  });

  it('closes its strip at both ends, with one southern point for every northern one', () => {
    ([...TRACK_IDS, 'feb6'] as const).forEach((id) => {
      const { north, south } = trackOf(id);
      expect(south).toHaveLength(north.length);
      expect(between(north[0], south[0])).toBeLessThan(1);
      const last = north.length - 1;
      expect(between(north[last], south[last])).toBeLessThan(1);
    });
  });

  it('has its northern edge about 87 km north of Tarifa', () => {
    const near = trackOf('aug2').north.reduce((best, site) =>
      Math.abs(site.longitude + 5.606) < Math.abs(best.longitude + 5.606) ? site : best,
    );
    expect(Math.abs((near.latitude - 36.0139) * 111 - 87)).toBeLessThan(6);
  });

  it('gives the same line again', () => {
    expect(trackOf('last')).toBe(trackOf('last'));
  });
});

describe('TRACK_FACTS', () => {
  it('agree with the shadow at greatest eclipse', () => {
    TRACK_IDS.forEach((id) => {
      const { nearestUt, moonKm } = EVENTS[id];
      expect(
        Math.abs((spotAt(id, nearestUt)?.widthKm ?? 0) - TRACK_FACTS[id].widthKm),
      ).toBeLessThan(3);
      expect(Math.abs((spotSpeed(id, nearestUt) ?? 0) - TRACK_FACTS[id].speedKmh)).toBeLessThan(40);
      expect(TRACK_FACTS[id].moonKm).toBe(moonKm);
    });
  });
});
