import { describe, expect, it } from 'vitest';
import { FLUID_PORTS } from '../dimensions';
import { HOSE_ROOTS } from './places';
import { rootFlow, rootRoute } from './roots';

describe('the pipes behind the hose plate', () => {
  it('end under the root of their hose', () => {
    FLUID_PORTS.forEach((_, port) => {
      const route = rootRoute(port);
      const { x, z } = route[route.length - 1];
      expect(x).toBeCloseTo(HOSE_ROOTS[port].elements[12], 6);
      expect(z).toBeCloseTo(HOSE_ROOTS[port].elements[14], 6);
    });
  });

  it('carry the ammonia of the outlet away from the pump and all others to it', () => {
    const lines = rootFlow();
    const isOut = lines.map(({ route }) => route[0].x < route[route.length - 1].x);
    expect(isOut).toEqual([false, false, true, false]);
  });
});
