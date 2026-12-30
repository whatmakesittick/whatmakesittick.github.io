import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { EVENT_IDS, MONTH_IDS } from '../ids';
import type { EventId } from '../ids';
import { shadowAt } from './elements';
import { EVENTS, missDegrees, moonPath, pathHeight, rollOf } from './months';
import { EARTH_KM, TILT_TOP } from './scale';

const PALE_REACH_KM = 10_000;

describe('months', () => {
  it('hit twice in 2027 and miss eleven times', () => {
    const results = MONTH_IDS.map((id) => EVENTS[id].result);
    expect(results.filter((result) => result === 'miss')).toHaveLength(11);
    expect([EVENTS.feb6.result, EVENTS.aug2.result]).toEqual(['ring', 'total']);
  });

  it('miss by more than the pale shadow can reach', () => {
    MONTH_IDS.filter((id) => EVENTS[id].result === 'miss').forEach((id) =>
      expect(Math.abs(EVENTS[id].missKm)).toBeGreaterThan(PALE_REACH_KM),
    );
  });

  it('stay inside the tilt of the path of the Moon', () => {
    EVENT_IDS.forEach((id) => expect(Math.abs(missDegrees(id))).toBeLessThan(5.3));
  });
});

describe('rollOf', () => {
  it.each([
    ['jan7', 7.4],
    ['feb6', 17.8],
    ['may6', 16.9],
    ['jun4', 6.9],
    ['aug2', -15.5],
    ['last', -18.4],
  ] as const)('levels the path of the Earth in %s', (event: EventId, degrees) => {
    expect(toDegrees(rollOf(event))).toBeCloseTo(degrees, 1);
  });
});

describe('moonPath', () => {
  it('runs through the Moon on the line to the Sun', () => {
    EVENT_IDS.forEach((event) =>
      expect(pathHeight(0, moonPath(event).node)).toBeCloseTo(EVENTS[event].gamma, 6),
    );
  });

  it('climbs or sinks as the Moon does', () => {
    EVENT_IDS.filter((id) => Math.abs(EVENTS[id].gamma) < TILT_TOP * 0.8).forEach((event) => {
      const { nearestUt } = EVENTS[event];
      const [now, later] = [shadowAt(event, nearestUt), shadowAt(event, nearestUt + 600)];
      const slope = Math.atan2(later.y - now.y, later.x - now.x) - rollOf(event);
      const { node } = moonPath(event);
      expect(Math.sign(pathHeight(0.01, node) - pathHeight(0, node))).toBe(Math.sign(slope));
    });
  });

  it('is counted in radii of the Earth', () => {
    expect(TILT_TOP * EARTH_KM).toBeCloseTo(34_500, -2);
  });
});
