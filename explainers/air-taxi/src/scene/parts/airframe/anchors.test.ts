import { describe, expect, it } from 'vitest';
import type { Point } from '../../../ids';
import { GEAR_SEGMENTS, insideFuselage, insideVTail, insideWing } from '../../../model/layout';
import { labelPoints } from './anchors';
import { MAIN_SPAT } from './places';
import { bodySection } from './shape';

const SURFACE_GAP_M = 0.02;

function points(): Record<string, Point> {
  return labelPoints() as Record<string, Point>;
}

describe('label anchors', () => {
  it('sit on the side the usual cameras see', () => {
    Object.values(points()).forEach(([, , z]) => expect(z).toBeGreaterThan(0));
  });

  it('stay outside the body, the wing and the tail', () => {
    Object.values(points()).forEach((point) => {
      expect(insideWing(point, SURFACE_GAP_M)).toBe(false);
      expect(insideVTail(point, SURFACE_GAP_M)).toBe(false);
    });
    const [x, , z] = points().cabin;
    expect(z).toBeGreaterThan(bodySection(x).halfWidth + SURFACE_GAP_M);
    expect(insideFuselage(points().wing, 0)).toBe(false);
  });

  it('keeps the gear anchor beside the wheel fairing', () => {
    const [, , wheelZ] = GEAR_SEGMENTS[2].to;
    expect(points().gear[2] - wheelZ).toBeGreaterThan(MAIN_SPAT[2] + SURFACE_GAP_M);
  });
});
