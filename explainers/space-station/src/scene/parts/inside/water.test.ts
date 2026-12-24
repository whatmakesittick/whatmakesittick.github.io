import { describe, expect, it } from 'vitest';
import { SIDES } from '../../../model/layout';
import { ROW_Y } from '../cut';
import type { FlowLine } from './flowMaterial';
import { WATER_PUMP } from './places';
import { waterLines } from './water';

const LONGEST_GAP = WATER_PUMP.top - WATER_PUMP.bottom + 0.01;
const REACH_OF_THE_ROOM = 2.02;

const lastOf = ({ route }: FlowLine) => route[route.length - 1];

describe('the water at the wall', () => {
  it('runs on from pipe to pipe and never jumps in warmth', () => {
    SIDES.forEach((side) => {
      const lines = waterLines[side]();
      lines.slice(1).forEach((next, i) => {
        expect(next.route[0].distanceTo(lastOf(lines[i]))).toBeLessThan(LONGEST_GAP);
        expect(next.warmth[0]).toBe(lines[i].warmth[1]);
        expect(next.start).toBeGreaterThan(lines[i].start ?? 0);
      });
    });
  });

  it('comes back to where it left the rack', () => {
    const lines = waterLines.port();
    expect(lastOf(lines[lines.length - 1]).distanceTo(lines[0].route[0])).toBeLessThan(LONGEST_GAP);
  });

  it('serves the racks on the far side through exchanger A, inside the hull', () => {
    const [warm, , , , cold] = waterLines.starboard();
    [warm.route[0], lastOf(cold)].forEach((end) => expect(end.z).toBeGreaterThan(1));
    [warm, cold].forEach(({ route }) =>
      route.forEach(({ y, z }) => expect(Math.hypot(y - ROW_Y, z)).toBeLessThan(REACH_OF_THE_ROOM)),
    );
  });
});
