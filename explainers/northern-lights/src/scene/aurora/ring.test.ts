import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { dipoleOf, placeAt, ringAt, ringPlace } from '../../model';
import { emptyStrip } from './rays';
import { RING_STRANDS, layRing, layRingRays, nightShare, northOf } from './ring';
import { emptyTrack } from './strands';

const ringOf = (kp: number) => ringAt({ kp, city: 'churchill', turned: false });
const POINTS = 240;

describe('the ring', () => {
  it('finds the place of every share as the model has it', () => {
    const ring = ringOf(7);
    const north = northOf(ring);
    [-3, -1.2, 0, 0.7, 2.9].forEach((hour) =>
      [-0.2, 0, 0.3, 0.8, 1].forEach((share) => {
        const exact = toRadians(dipoleOf(placeAt(ringPlace(ring, share, hour))).latitude);
        expect(north(hour, share)).toBeCloseTo(exact, 2);
      }),
    );
  });

  it('is bright round midnight and almost dark by day', () => {
    expect(nightShare(-0.35)).toBeCloseTo(1);
    expect(nightShare(0.5)).toBeGreaterThan(0.5);
    [-3.1, 2.6, 3.1].forEach((hour) => expect(nightShare(hour)).toBeLessThan(0.05));
  });

  it('has arcs that wander inside the oval, and reach further south in a storm', () => {
    const track = emptyTrack(POINTS);
    const farthest = [2, 9].map((kp) => {
      const ring = ringOf(kp);
      const north = northOf(ring);
      const midnight = toRadians(ring.midnightTurnDeg);
      return Math.min(
        ...RING_STRANDS.map((_strand, index) => {
          layRing(ring, index, track);
          track.north.forEach((at, point) => {
            const hour = track.turn[point] - midnight;
            expect(at).toBeGreaterThan(north(hour, -0.25));
            expect(at).toBeLessThan(north(hour, 1.2));
          });
          return Math.min(...track.north);
        }),
      );
    });
    expect(farthest[1]).toBeLessThan(farthest[0] - toRadians(8));
  });

  it('lets every arc start and end in the dark and break up between', () => {
    const strip = emptyStrip(POINTS);
    RING_STRANDS.forEach((_strand, index) => {
      layRingRays(strip, index);
      const most = Math.max(...strip.light);
      expect(strip.light[0]).toBe(0);
      expect(strip.light[POINTS - 1]).toBe(0);
      const between = strip.light.slice(POINTS / 4, (3 * POINTS) / 4);
      expect(Math.min(...between)).toBeLessThan(0.4 * most);
      expect(Math.min(...strip.light)).toBeGreaterThanOrEqual(0);
    });
  });
});
