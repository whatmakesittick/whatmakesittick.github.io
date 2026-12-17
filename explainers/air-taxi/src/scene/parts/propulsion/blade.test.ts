import { describe, expect, it } from 'vitest';
import { PROPELLER_RADIUS_M } from '../../../model/scale';
import { BLADE } from './constants';
import { bladeGeometry, chordAt, spanStations, sweepAt, twistAt } from './blade';

describe('blade shape', () => {
  it('is widest near the root and rounds off at the tip', () => {
    expect(chordAt(BLADE.widest)).toBeCloseTo(BLADE.widestChord);
    expect(chordAt(BLADE.roundFrom)).toBeCloseTo(BLADE.tipChord);
    expect(chordAt(PROPELLER_RADIUS_M)).toBe(0);
  });

  it('twists from the root to the tip about the three quarter radius', () => {
    expect(twistAt(0.75 * PROPELLER_RADIUS_M)).toBeCloseTo(0, 1);
    expect(twistAt(BLADE.cuffTo)).toBeGreaterThan(10);
    expect(twistAt(PROPELLER_RADIUS_M)).toBeLessThan(0);
    expect(sweepAt(PROPELLER_RADIUS_M)).toBeCloseTo(BLADE.sweep);
  });

  it('mirrors the two hands', () => {
    const right = bladeGeometry(1, '#222222', '#cccccc').getAttribute('position');
    const left = bladeGeometry(-1, '#222222', '#cccccc').getAttribute('position');
    expect(left.count).toBe(spanStations().length * BLADE.sectionPoints);
    expect(left.getZ(40)).toBeCloseTo(-right.getZ(40));
    expect(left.getY(40)).toBeCloseTo(right.getY(40));
  });
});
