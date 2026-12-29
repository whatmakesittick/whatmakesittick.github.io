import { describe, expect, it } from 'vitest';
import type { Run } from '../ids';
import { CYCLE, FLIGHT, KEPT, aimedRun, secondsAt } from './clock';
import { TRAIL_POINTS, TRAIL_SHELL_M, TRAIL_START_M, trailAt } from './trail';

const RUNS: readonly Run[] = [FLIGHT, KEPT, aimedRun(1545)];

function trailOn(unit: number, run: Run = FLIGHT) {
  return trailAt(secondsAt(unit, run), run);
}

describe('trail', () => {
  it('has as many points behind as ahead, all within its shell', () => {
    RUNS.forEach((run) => {
      for (let unit = 0; unit <= CYCLE; unit += 2.5) {
        const trail = trailOn(unit, run);
        expect(trail.filter(({ flown }) => flown)).toHaveLength(TRAIL_POINTS);
        expect(trail).toHaveLength(2 * TRAIL_POINTS);
        trail.forEach(({ at }) => {
          at.forEach((value) => expect(Number.isFinite(value)).toBe(true));
          expect(Math.hypot(...at)).toBeLessThan(TRAIL_SHELL_M + 1e-6);
        });
      }
    });
  });

  it('starts close to the vehicle and grows outwards', () => {
    const flown = trailOn(68).slice(0, TRAIL_POINTS).toReversed();
    const reaches = flown.map(({ at }) => Math.hypot(...at));
    expect(reaches[0]).toBeGreaterThan(TRAIL_START_M * 0.5);
    expect(reaches[0]).toBeLessThan(TRAIL_START_M * 3);
    expect(reaches[8]).toBeGreaterThan(reaches[0]);
  });

  it('has no way behind it on the pad and none ahead at the end', () => {
    const reach = ({ at }: { at: readonly number[] }) => Math.hypot(...at);
    expect(Math.max(...trailOn(10).slice(0, TRAIL_POINTS).map(reach))).toBeLessThan(1);
    expect(Math.max(...trailOn(CYCLE).slice(TRAIL_POINTS).map(reach))).toBeLessThan(1);
  });

  it('sees the way back down to the pad during the climb', () => {
    [13, 20, 30, 40].forEach((unit) =>
      expect(
        trailOn(unit)
          .slice(0, TRAIL_POINTS)
          .every(({ seen }) => seen),
      ).toBe(true),
    );
  });

  it('hides the points that lie behind the Earth or the Moon', () => {
    expect(trailOn(75).some(({ seen }) => !seen)).toBe(true);
    expect(trailOn(62).some(({ seen }) => !seen)).toBe(true);
    expect(trailOn(68).every(({ seen }) => seen)).toBe(true);
  });
});
