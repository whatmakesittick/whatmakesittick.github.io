import { describe, expect, it } from 'vitest';
import { WING, insideFuselage, insideVTail, insideWing } from '../../../model/layout';
import {
  TAIL_TIP_Z,
  WING_TIP_Z,
  chordAround,
  halfThickness,
  tailPoint,
  wingPoint,
  wingSurfaceY,
} from './foil';

const AROUND = 40;

function aroundAll(): number[] {
  return Array.from({ length: AROUND }, (_, i) => i / AROUND);
}

describe('lifting surfaces', () => {
  it('rounds the leading edge and thins the trailing edge', () => {
    expect(halfThickness(0)).toBe(0);
    expect(halfThickness(0.01)).toBeGreaterThan(0.015);
    expect(halfThickness(1)).toBeLessThan(0.011);
  });

  it('walks the airfoil from the trailing edge over the top to the leading edge and back', () => {
    expect(chordAround(0)).toEqual({ chord: 1, side: 1 });
    expect(chordAround(0.5).chord).toBeCloseTo(0, 9);
    expect(chordAround(0.75).side).toBe(-1);
  });

  it('keeps the wing inside its outline up to the tip pod', () => {
    for (let z = -WING.tipZ; z <= WING.tipZ; z += 0.1) {
      aroundAll().forEach((v) => expect(insideWing(wingPoint(z, v), 0)).toBe(true));
    }
    expect(WING_TIP_Z).toBeGreaterThan(WING.tipZ);
  });

  it('cambers the wing so the top bulges more than the bottom', () => {
    const top = wingSurfaceY(1.0, 1, 1) - wingSurfaceY(1.4, 1, 1);
    const bottom = wingSurfaceY(1.4, 1, -1) - wingSurfaceY(1.0, 1, -1);
    expect(top).toBeGreaterThan(bottom);
  });

  it('keeps the V-tail inside its outline or the tail boom', () => {
    for (let span = -2.1; span <= 2.1; span += 0.1) {
      aroundAll().forEach((v) => {
        const point = tailPoint(span, v);
        expect(insideVTail(point, 0.001) || insideFuselage(point, 0.02)).toBe(true);
      });
    }
    expect(TAIL_TIP_Z).toBeGreaterThan(2.11);
  });
});
