import { describe, expect, it } from 'vitest';
import { CITY_IDS } from '../ids';
import type { CityId, VerdictId } from '../ids';
import { magneticOf } from './magnetic';
import { edgeOf, outlookOf, polewardOf, ringAt, ringPlace, sunAt } from './ring';
import { CITIES, FLARE, MIDNIGHT_DEG } from './scale';

const NIGHT = { kp: null, city: 'churchill', turned: false } as const;

describe('the auroral oval', () => {
  it('comes two degrees closer with each step', () => {
    expect(edgeOf(0)).toBe(66);
    expect(edgeOf(9)).toBe(48);
    expect(polewardOf(9)).toBeGreaterThan(edgeOf(0));
  });

  it('is the ring of an ordinary night until the reader asks for a storm', () => {
    expect(ringAt(NIGHT)).toMatchObject({ kp: 2, night: true, edge: 62 });
    expect(ringAt({ ...NIGHT, kp: 2 })).toMatchObject({ night: false, edge: 62 });
    expect(ringAt({ ...NIGHT, kp: 9 }).strength).toBe(1);
  });

  it('has the real burst inside it', () => {
    const { edge, poleward } = ringAt(NIGHT);
    const { latitude } = magneticOf(FLARE);
    expect(latitude).toBeGreaterThan(edge);
    expect(latitude).toBeLessThan(poleward);
  });

  it('turns until it is midnight in the chosen city', () => {
    expect(ringAt(NIGHT).midnightDeg).toBe(MIDNIGHT_DEG);
    const ring = ringAt({ kp: 5, city: 'berlin', turned: true });
    expect(ring.midnightDeg).toBe(CITIES.berlin.longitude);
    expect(sunAt(ring).longitude - ring.midnightDeg).toBe(180);
  });

  it('lies closer to the pole by day', () => {
    const ring = ringAt({ ...NIGHT, kp: 4 });
    expect(ringPlace(ring, 0, 0).latitude).toBeCloseTo(58);
    expect(ringPlace(ring, 0, Math.PI).latitude).toBeCloseTo(66);
    expect(ringPlace(ring, 1, Math.PI).latitude).toBeGreaterThan(74);
    const before = ringPlace(ring, 0.5, -Math.PI / 2);
    expect(ring.midnightTurnDeg - before.turnDeg).toBeCloseTo(90);
  });
});

describe('what a city sees', () => {
  it.each<[CityId, number, VerdictId, number]>([
    ['reykjavik', 0, 'north', 28],
    ['edinburgh', 5, 'north', 17],
    ['berlin', 5, 'low', 4],
    ['berlin', 7, 'north', 15],
    ['kyiv', 9, 'north', 41],
    ['newYork', 8, 'north', 44],
    ['tokyo', 9, 'red', 2],
  ])('%s at Kp %s: %s, %s degrees up', (city, kp, verdict, angle) => {
    const outlook = outlookOf(city, kp);
    expect(outlook.verdict).toBe(verdict);
    expect(Math.round(outlook.angleDeg)).toBe(angle);
  });

  it('is under the ring in the north and out of sight in Tokyo', () => {
    expect(outlookOf('churchill', null)).toMatchObject({ verdict: 'overhead', distanceKm: 0 });
    expect(outlookOf('berlin', 9).verdict).toBe('overhead');
    expect(outlookOf('tokyo', null).verdict).toBe('none');
  });

  it('never gets worse when the storm grows', () => {
    const order: VerdictId[] = ['none', 'red', 'low', 'north', 'overhead'];
    CITY_IDS.forEach((city) => {
      const ranks = Array.from({ length: 10 }, (_, kp) =>
        order.indexOf(outlookOf(city, kp).verdict),
      );
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    });
  });
});
