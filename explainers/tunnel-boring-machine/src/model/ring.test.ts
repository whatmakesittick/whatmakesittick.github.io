import { describe, expect, it } from 'vitest';
import { JACK_PAIRS } from './constants';
import { JACK_STROKE, KEY_INDEX, SEGMENTS, jackPairsFor } from './layout';
import { jackStrokes, ringsBuiltAt, segmentPose, segmentsPlaced } from './ring';

describe('ring', () => {
  it('closes the ring with ten pieces', () => {
    expect(SEGMENTS.reduce((sum, piece) => sum + piece.spanDeg, 0)).toBeCloseTo(360, 6);
    expect(SEGMENTS.filter((piece) => piece.kind === 'adjacent')).toHaveLength(2);
    expect(SEGMENTS[KEY_INDEX].massT).toBeCloseTo(4.8, 1);
  });

  it('gives every jack pair to one piece', () => {
    const owners = Array.from(
      { length: JACK_PAIRS },
      (_, pair) => SEGMENTS.filter((_, index) => jackPairsFor(index).includes(pair)).length,
    );
    expect(owners.every((count) => count === 1)).toBe(true);
    expect(jackPairsFor(KEY_INDEX).length).toBeGreaterThan(0);
  });

  it('slides the key in along the axis', () => {
    expect(segmentPose(KEY_INDEX, 61).axial).toBeCloseTo(1, 6);
    expect(segmentPose(KEY_INDEX, 71).axial).toBeCloseTo(0, 6);
    expect(segmentsPlaced(56.9)).toBe(9);
    expect(segmentsPlaced(72)).toBe(10);
  });

  it('keeps every stroke inside the jack', () => {
    expect(jackStrokes(0)[0]).toBeCloseTo(JACK_STROKE.start, 6);
    expect(jackStrokes(29.999)[0]).toBeCloseTo(JACK_STROKE.end, 2);
    expect(jackStrokes(146)[0]).toBeCloseTo(JACK_STROKE.end, 6);
    for (let s = 0; s <= 170; s += 0.25) {
      for (const stroke of jackStrokes(s)) {
        expect(stroke).toBeGreaterThanOrEqual(JACK_STROKE.retracted - 1e-9);
        expect(stroke).toBeLessThanOrEqual(JACK_STROKE.end + 1e-9);
      }
    }
  });

  it('stops counting rings once the head is in the shaft', () => {
    expect(ringsBuiltAt(170)).toBe(ringsBuiltAt(146));
  });
});
