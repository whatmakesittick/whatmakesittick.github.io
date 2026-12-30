import { describe, expect, it } from 'vitest';
import { EVENT_IDS } from '../ids';
import { shadowAt } from './elements';
import { EVENTS } from './months';

describe('shadowAt', () => {
  it('passes the middle of the Earth as far away as published', () => {
    EVENT_IDS.forEach((event) => {
      const { gamma, nearestUt } = EVENTS[event];
      const { x, y } = shadowAt(event, nearestUt);
      expect(Math.sign(y) * Math.hypot(x, y)).toBeCloseTo(gamma, 2);
    });
  });

  it('has a dark cone in August and none on the ground in February', () => {
    expect(shadowAt('aug2', EVENTS.aug2.nearestUt).l2).toBeLessThan(0);
    expect(shadowAt('last', EVENTS.last.nearestUt).l2).toBeLessThan(0);
    expect(shadowAt('feb6', EVENTS.feb6.nearestUt).l2).toBeGreaterThan(0);
  });

  it('turns the Earth by a quarter in six hours', () => {
    const { nearestUt } = EVENTS.aug2;
    const turned =
      shadowAt('aug2', nearestUt + 10_800).mu - shadowAt('aug2', nearestUt - 10_800).mu;
    expect(turned).toBeCloseTo(Math.PI / 2, 2);
  });
});
