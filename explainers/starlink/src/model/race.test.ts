import { describe, expect, it } from 'vitest';
import { RACE_IDS } from '../ids';
import { CYCLE } from './clock';
import { BOAT_AT, PLACES } from './layout';
import { RACES, raceTimes, readRace } from './race';
import { directionOf, groundKm } from './scale';

const TABLE = [
  { id: 'short', spaceKm: 1588, spaceMs: 5.3, glassMs: 2.9, totalMs: 8.3 },
  { id: 'middle', spaceKm: 3541, spaceMs: 11.8, glassMs: 11.8, totalMs: 14.8 },
  { id: 'long', spaceKm: 6951, spaceMs: 23.2, glassMs: 27.3, totalMs: 30.3 },
] as const;

const PLACES_IN_RACE = { ...PLACES, boat: BOAT_AT.ocean };

describe('race', () => {
  it.each(TABLE)('times the $id race', (row) => {
    const times = raceTimes(row.id);
    expect(times.spaceKm).toBeCloseTo(row.spaceKm, 0);
    expect(times.spaceMs).toBeCloseTo(row.spaceMs, 1);
    expect(times.glassMs).toBeCloseTo(row.glassMs, 1);
    expect(times.totalMs).toBeCloseTo(row.totalMs, 1);
    expect(times.totalMs - times.finishMs).toBeCloseTo(3);
  });

  it('runs over the real way between its two places', () => {
    RACE_IDS.forEach((id) => {
      const { from, to, groundKm: km } = RACES[id];
      const [start, end] = [from, to].map((place) => directionOf(PLACES_IN_RACE[place]));
      expect(Math.abs(groundKm(start, end) - km) / km).toBeLessThan(0.001);
    });
  });

  it('lets glass win the short race, space the long one, and nobody the middle one', () => {
    const lead = (id: 'short' | 'middle' | 'long') => {
      const { spaceMs, glassMs } = raceTimes(id);
      return glassMs - spaceMs;
    };
    expect(lead('short')).toBeLessThan(-2);
    expect(Math.abs(lead('middle'))).toBeLessThan(0.1);
    expect(lead('long')).toBeCloseTo(4, 0);
  });

  it('starts both pulses together and leaves a finished one at its end', () => {
    RACE_IDS.forEach((id) => {
      expect(readRace(id, 0)).toMatchObject({ id, ms: 0, spaceShare: 0, glassShare: 0 });
      const { totalMs } = raceTimes(id);
      const end = readRace(id, CYCLE);
      expect(end).toMatchObject({ spaceShare: 1, glassShare: 1 });
      expect(end.ms).toBeCloseTo(totalMs);
    });
    const late = readRace('long', 80);
    expect(late.spaceShare).toBe(1);
    expect(late.glassShare).toBeCloseTo(late.ms / late.glassMs);
    expect(late.glassShare).toBeLessThan(1);
  });
});
