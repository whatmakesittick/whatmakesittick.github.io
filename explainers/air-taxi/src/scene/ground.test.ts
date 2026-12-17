import { describe, expect, it } from 'vitest';
import {
  MAX_POLAR_ANGLE,
  cameraPolarLimit,
  floorUnder,
  nearPlaneChanged,
  nearPlaneFor,
} from './ground';

const DECKS = [
  { x: 0, y: 20, z: -10 },
  { x: 7000, y: 6, z: 0 },
];

describe('air taxi camera guard', () => {
  it('stands on the deck only over its building', () => {
    expect(floorUnder(5, -5, DECKS)).toBe(20);
    expect(floorUnder(80, 40, DECKS)).toBe(0);
    expect(floorUnder(7005, 3, DECKS)).toBe(6);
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
