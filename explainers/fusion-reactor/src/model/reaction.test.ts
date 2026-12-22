import { describe, expect, it } from 'vitest';
import { axisDistance } from './geometry';
import { MEETING_POINT, REACTION_PERIOD, reactionAt } from './reaction';
import { FULL_POWER } from './shot';

const BURN_START = 19;
const at = (share: number) => reactionAt(BURN_START + share * REACTION_PERIOD, FULL_POWER.fusion);
const travelled = (point: readonly number[]) =>
  Math.hypot(...point.map((value, axis) => value - MEETING_POINT[axis]));

describe('reactionAt', () => {
  it('is idle outside the burn', () => {
    expect(reactionAt(10, 0).stage).toBe('idle');
    expect(reactionAt(28, FULL_POWER.fusion).strength).toBe(0);
  });

  it('approaches, merges, and flies apart', () => {
    expect([at(0.1), at(0.38), at(0.7)].map(({ stage }) => stage)).toEqual([
      'approach',
      'merge',
      'flight',
    ]);
    expect(travelled(at(0.38).deuteron)).toBeCloseTo(0);
  });

  it('sends the neutron straight through the magnet and keeps the helium close', () => {
    const { neutron, helium } = at(0.95);
    expect(neutron[1]).toBe(0);
    expect(neutron[0] / neutron[2]).toBeCloseTo(MEETING_POINT[0] / MEETING_POINT[2]);
    expect(axisDistance(at(0.999).neutron)).toBeGreaterThan(3.73);
    expect(Math.abs(axisDistance(helium) - axisDistance(MEETING_POINT))).toBeLessThan(0.05);
  });
});
