import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { hoseLine, hoseRoute } from './hoses';
import { HOSE_ROOTS, WALL_PORTS } from './places';

const REACH_OF_A_PLUG = 0.06;

describe('the water hoses of the open rack', () => {
  it('join the rack to the ports of exchanger B', () => {
    (['cold', 'warm'] as const).forEach((end) => {
      const route = hoseRoute(end);
      const [root, port] = [HOSE_ROOTS[end], WALL_PORTS.port[end]].map((at) => new Vector3(...at));
      expect(route[0].distanceTo(root)).toBeLessThan(REACH_OF_A_PLUG);
      expect(route[route.length - 1].distanceTo(port)).toBeLessThan(REACH_OF_A_PLUG);
    });
  });

  it('bring cold water to the rack and take warm water to the wall', () => {
    const startsAt = (end: 'cold' | 'warm') => hoseLine(end).route[0].x;
    expect(startsAt('cold')).toBeLessThan(HOSE_ROOTS.cold[0] - REACH_OF_A_PLUG);
    expect(startsAt('warm')).toBeGreaterThan(WALL_PORTS.port.warm[0] + REACH_OF_A_PLUG);
  });
});
