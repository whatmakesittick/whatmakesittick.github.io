import { describe, expect, it } from 'vitest';
import { JACK_PAIRS } from './constants';
import { anchorPoint, jackAzimuthDeg, regionBox, segmentCentre } from './layout';

describe('layout', () => {
  it('moves the portal and breach regions with the distance to the shaft', () => {
    const near = regionBox('portal', { distance: 2, surfaceTop: 20 });
    const far = regionBox('portal', { distance: 12, surfaceTop: 20 });
    expect(far.min[2] - near.min[2]).toBeCloseTo(10, 9);
    expect(far.max[2] - near.max[2]).toBeCloseTo(10, 9);
  });

  it('keeps the head region on the machine whatever the distance', () => {
    const context = { distance: 400, surfaceTop: 60 };
    expect(regionBox('head', context)).toEqual(regionBox('head', { ...context, distance: 3 }));
  });

  it('spreads the jack pairs once round the ring', () => {
    const step = jackAzimuthDeg(1) - jackAzimuthDeg(0);
    expect(step * JACK_PAIRS).toBeCloseTo(360, 9);
  });

  it('puts a seated segment on the ring and the head anchor on the axis', () => {
    const [x, y, z] = segmentCentre({ azimuth: 0, radial: 0, axial: 0, z: -14 } as never);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeGreaterThan(6.5);
    expect(z).toBe(-14);
    const [headX, headY] = anchorPoint('head', 5);
    expect([headX, headY]).toEqual([0, 0]);
  });
});
