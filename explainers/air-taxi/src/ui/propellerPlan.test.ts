import { describe, expect, it } from 'vitest';
import { STATIONS } from '../model';
import {
  DISC_RADIUS,
  DISC_SPOTS,
  FULL_DISC_LOAD,
  fuselagePath,
  loadRadius,
  planPoint,
  planViewBox,
} from './propellerPlan';

const MIN_GAP = 1;

function viewBox(): number[] {
  return planViewBox().split(' ').map(Number);
}

describe('propeller plan', () => {
  it('puts the nose up the page and the right wing to the right', () => {
    expect(planPoint([2, 3])).toEqual([30, -20]);
    expect(planPoint([-1, -0.5])).toEqual([-5, 10]);
    expect(fuselagePath()).toMatch(/^M0 -29\.5 /);
  });

  it('draws six discs of the propeller radius inside a wide view, mirrored side to side', () => {
    const [left, top, width, height] = viewBox();
    expect(width).toBeGreaterThan(height);
    expect(left).toBe(-width / 2);
    expect(DISC_SPOTS.map(({ station }) => station)).toEqual([1, 2, 3, 4, 5, 6]);
    DISC_SPOTS.forEach(({ station, cx, cy }) => {
      expect(Math.sign(cx)).toBe(STATIONS[station].side);
      expect(Math.abs(cx) + DISC_RADIUS).toBeLessThan(width / 2);
      expect(cy - DISC_RADIUS).toBeGreaterThan(top);
      expect(cy + DISC_RADIUS).toBeLessThan(top + height);
    });
    const [tipLeft, inboardLeft, inboardRight, tipRight, tailLeft, tailRight] = DISC_SPOTS;
    expect(tipLeft.cx).toBe(-tipRight.cx);
    expect(inboardLeft.cy).toBe(inboardRight.cy);
    expect(tailLeft.cy).toBeGreaterThan(inboardLeft.cy);
    expect(tailLeft.cx).toBe(-tailRight.cx);
  });

  it('keeps the discs apart', () => {
    DISC_SPOTS.forEach((a, i) =>
      DISC_SPOTS.slice(i + 1).forEach((b) =>
        expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThan(2 * DISC_RADIUS + MIN_GAP),
      ),
    );
  });

  it('grows the filled area with the load up to the heaviest share of four', () => {
    expect(loadRadius(0)).toBe(0);
    expect(loadRadius(-0.1)).toBe(0);
    expect(loadRadius(FULL_DISC_LOAD)).toBe(DISC_RADIUS);
    expect(loadRadius(1)).toBe(DISC_RADIUS);
    expect((loadRadius(FULL_DISC_LOAD / 4) / DISC_RADIUS) ** 2).toBeCloseTo(0.25, 2);
    expect(loadRadius(1 / 6)).toBeLessThan(loadRadius(0.25));
  });
});
