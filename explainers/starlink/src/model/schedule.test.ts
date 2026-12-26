import { describe, expect, it } from 'vitest';
import type { RouteId } from '../ids';
import { satelliteAt } from './constellation';
import { BOAT_AT, PLACES } from './layout';
import {
  SKY_RANGE,
  SLOT_SECONDS,
  choicesUntil,
  satellitesOf,
  skySchedule,
  slotAt,
} from './schedule';
import { ORBIT_HEIGHT_KM, directionOf, elevationDeg, worldPoint } from './scale';

const SLOTS = SKY_RANGE.max / SLOT_SECONDS;

const FIRST_SATELLITES = [
  { sky: 0, satellite: '44.11', changed: 0, total: 0 },
  { sky: 15, satellite: '44.10', changed: 1, total: 1 },
  { sky: 30, satellite: '44.10', changed: 1, total: 2 },
  { sky: 60, satellite: '44.10', changed: 1, total: 4 },
  { sky: 75, satellite: '44.10', changed: 1, total: 5 },
  { sky: 90, satellite: '44.9', changed: 2, total: 6 },
  { sky: 150, satellite: '44.8', changed: 3, total: 10 },
  { sky: 210, satellite: '44.8', changed: 3, total: 14 },
  { sky: 225, satellite: '44.7', changed: 4, total: 15 },
  { sky: 240, satellite: '44.7', changed: 4, total: 16 },
];

function nameOf(route: RouteId, slot: number): string {
  const { plane, place } = satellitesOf(route, slot)[0];
  return `${plane}.${place}`;
}

function eastOfBoat(route: RouteId, slot: number, seconds: number): number[] {
  const frame = BOAT_AT[route];
  return satellitesOf(route, slot).map(
    (pick) => worldPoint(satelliteAt(pick, seconds), ORBIT_HEIGHT_KM, frame)[0],
  );
}

describe('schedule', () => {
  it('chooses anew every 15 seconds and holds the last slot', () => {
    expect([0, 14.9, 15, 239, 240, 300].map(slotAt)).toEqual([0, 0, 1, 15, 16, 16]);
    expect(skySchedule()).toHaveLength(SLOTS + 1);
    expect(skySchedule()).toBe(skySchedule());
  });

  it.each(FIRST_SATELLITES)('serves the boat with $satellite at $sky s', (row) => {
    expect(nameOf('ocean', slotAt(row.sky))).toBe(row.satellite);
    expect(choicesUntil('ocean', row.sky)).toEqual({ total: row.total, changed: row.changed });
  });

  it('changes the satellite of the near route six times in sixteen choices', () => {
    expect(nameOf('near', 0)).toBe('41.17');
    expect(choicesUntil('near', SKY_RANGE.max)).toEqual({ total: SLOTS, changed: 6 });
  });

  it('takes three satellites over the ocean and one near ireland', () => {
    skySchedule().forEach((_, slot) => {
      const names = satellitesOf('ocean', slot).map(({ plane, place }) => `${plane}.${place}`);
      expect(new Set(names).size).toBe(3);
      expect(satellitesOf('near', slot)).toHaveLength(1);
    });
  });

  it('serves only from high in the sky, from the start of a slot to its end', () => {
    const [boat, nearBoat] = [directionOf(BOAT_AT.ocean), directionOf(BOAT_AT.near)];
    const station = directionOf(PLACES.station);
    skySchedule().forEach(({ first, last, near }, slot) =>
      [slot * SLOT_SECONDS, (slot + 1) * SLOT_SECONDS].forEach((seconds) => {
        expect(elevationDeg(satelliteAt(first, seconds), boat)).toBeGreaterThanOrEqual(45);
        expect(elevationDeg(satelliteAt(last, seconds), station)).toBeGreaterThanOrEqual(40);
        expect(elevationDeg(satelliteAt(near, seconds), nearBoat)).toBeGreaterThanOrEqual(40);
        expect(elevationDeg(satelliteAt(near, seconds), station)).toBeGreaterThanOrEqual(40);
      }),
    );
  });

  it('moves every satellite of the trip eastward', () => {
    (['ocean', 'near'] as const).forEach((route) =>
      skySchedule().forEach((_, slot) => {
        const start = eastOfBoat(route, slot, slot * SLOT_SECONDS);
        const end = eastOfBoat(route, slot, (slot + 1) * SLOT_SECONDS);
        end.forEach((east, index) => expect(east).toBeGreaterThan(start[index]));
      }),
    );
  });
});
