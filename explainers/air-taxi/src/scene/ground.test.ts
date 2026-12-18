import { describe, expect, it } from 'vitest';
import {
  MAX_POLAR_ANGLE,
  cameraPolarLimit,
  floorUnder,
  nearPlaneChanged,
  nearPlaneFor,
} from './ground';

function heightAt(x: number, z: number): number {
  if (Math.abs(x) <= 24 && Math.abs(z + 10) <= 24) return 20;
  if (x > 100 && x < 110) return 35;
  return z > 500 ? -3 : 0;
}

describe('air taxi camera guard', () => {
  it('stands on the highest roof under the camera or just beside it', () => {
    expect(floorUnder(5, -5, heightAt)).toBe(20);
    expect(floorUnder(80, 40, heightAt)).toBe(0);
    expect(floorUnder(97, 0, heightAt)).toBe(35);
    expect(floorUnder(0, 600, heightAt)).toBe(0);
  });

  it('keeps the camera two metres above the floor', () => {
    const target = 21;
    const distance = 50;
    const limit = cameraPolarLimit(target, distance, 20);
    expect(target + Math.cos(limit) * distance).toBeCloseTo(22, 5);
    expect(cameraPolarLimit(500, 50, 0)).toBe(MAX_POLAR_ANGLE);
  });

  it('pushes the near plane out with the distance', () => {
    expect(nearPlaneFor(4)).toBe(0.2);
    expect(nearPlaneFor(40)).toBe(1);
    expect(nearPlaneFor(400)).toBe(2);
    expect(nearPlaneChanged(1, 1.02)).toBe(false);
    expect(nearPlaneChanged(1, 1.2)).toBe(true);
  });
});
