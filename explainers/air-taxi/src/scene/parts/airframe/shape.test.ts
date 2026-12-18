import { describe, expect, it } from 'vitest';
import { insideFuselage, insideWing } from '../../../model/layout';
import { NOSE_CAP, TAIL_CAP, bodyPoint, bodySection } from './shape';

const ANGLES = 48;
const STEP_M = 0.05;
const FILLET_ALLOWANCE_M = 0.06;

function stations(): number[] {
  const count = Math.floor((NOSE_CAP.end - TAIL_CAP.end) / STEP_M);
  return Array.from({ length: count + 1 }, (_, i) => TAIL_CAP.end + i * STEP_M);
}

function ring(x: number) {
  return Array.from({ length: ANGLES }, (_, i) => bodyPoint(x, (i / ANGLES) * 2 * Math.PI));
}

describe('fuselage shape', () => {
  it('stays inside the frozen outline, the wing fillet only within a few centimetres', () => {
    stations().forEach((x) =>
      ring(x).forEach((point) => {
        const inside = insideFuselage(point, 0) || insideWing(point, 0);
        if (inside) return;
        expect(
          insideFuselage(point, FILLET_ALLOWANCE_M) || insideWing(point, FILLET_ALLOWANCE_M),
        ).toBe(true);
      }),
    );
  });

  it('keeps the cabin a few centimetres inside the outline', () => {
    const cabin = bodySection(-0.3);
    expect(cabin.halfWidth).toBeLessThan(0.66 - 0.01);
    expect(cabin.halfWidth).toBeGreaterThan(0.6);
  });

  it('closes the nose and the tail to a point', () => {
    expect(bodySection(NOSE_CAP.end).halfWidth).toBeCloseTo(0, 5);
    expect(bodySection(TAIL_CAP.end).halfHeight).toBeCloseTo(0, 5);
  });

  it('is mirror symmetric', () => {
    const right = bodyPoint(1.2, 1);
    const left = bodyPoint(1.2, -1);
    expect(left[1]).toBeCloseTo(right[1], 9);
    expect(left[2]).toBeCloseTo(-right[2], 9);
  });
});
