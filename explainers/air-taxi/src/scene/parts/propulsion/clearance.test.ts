import { describe, expect, it } from 'vitest';
import { chinInside, chinPoints, crossesSkin, linkPoints } from './clearance';

const TILTS = Array.from({ length: 91 }, (_, i) => i);

describe('inboard linkage clearance', () => {
  it('keeps the cowl chin out of the fixed nacelle at every degree', () => {
    const hits = TILTS.filter((tilt) => tilt > 0 && chinPoints(tilt).some(chinInside));
    expect(hits).toEqual([]);
  });

  it('swings the arms and mast through the open mouth, never through the skin', () => {
    const hits = TILTS.filter((tilt) => linkPoints(tilt).some(crossesSkin));
    expect(hits).toEqual([]);
  });
});
