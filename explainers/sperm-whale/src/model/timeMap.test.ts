import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from '../ids';
import { MOMENTS } from './moments';
import {
  CYCLE_UNITS,
  SPEED_RANGE,
  displayCycleSeconds,
  speedFactor,
  unitsPerSecond,
} from './playback';
import {
  CYCLE_S,
  PHASE_RANGES,
  PHASE_SECONDS,
  phaseAt,
  realSeconds,
  timeLapseFactor,
  unitsAtSeconds,
} from './timeMap';

describe('time map', () => {
  it('covers the cycle with touching phases', () => {
    expect(PHASE_RANGES.breathe.start).toBe(0);
    expect(PHASE_RANGES.ascend.end).toBe(CYCLE_UNITS);
    PHASE_IDS.slice(1).forEach((id, index) => {
      expect(PHASE_RANGES[id].start).toBe(PHASE_RANGES[PHASE_IDS[index]].end);
      expect(PHASE_SECONDS[id].start).toBe(PHASE_SECONDS[PHASE_IDS[index]].end);
    });
  });

  it('adds up to the 54 minute cycle', () => {
    expect(CYCLE_S).toBe(54 * 60);
  });

  it('maps units to seconds and back', () => {
    [0, 75, 150, 399, 400, 640, 800, 999].forEach((units) => {
      expect(unitsAtSeconds(realSeconds(units))).toBeCloseTo(units, 6);
    });
  });

  it('is continuous and rising across phase borders', () => {
    PHASE_IDS.slice(1).forEach((id) => {
      const border = PHASE_RANGES[id].start;
      expect(realSeconds(border - 1e-6)).toBeCloseTo(realSeconds(border), 3);
      expect(realSeconds(border)).toBe(PHASE_SECONDS[id].start);
    });
  });

  it('round trips through every segment including the joins', () => {
    for (let units = 0; units < CYCLE_UNITS; units += 2.5) {
      expect(unitsAtSeconds(realSeconds(units))).toBeCloseTo(units, 6);
    }
    for (let seconds = 0; seconds < CYCLE_S; seconds += 7.3) {
      expect(realSeconds(unitsAtSeconds(seconds))).toBeCloseTo(seconds, 6);
    }
    [150, 180, 400, 800, 970].forEach((units) => {
      expect(unitsAtSeconds(realSeconds(units))).toBeCloseTo(units, 9);
    });
  });

  it('is continuous at the segment joins and the loop wrap', () => {
    [150, 180, 400, 800, 970].forEach((units) => {
      expect(realSeconds(units - 1e-6)).toBeCloseTo(realSeconds(units), 3);
      expect(realSeconds(units + 1e-6)).toBeCloseTo(realSeconds(units), 3);
    });
    expect(realSeconds(1000 - 1e-6)).toBeCloseTo(CYCLE_S, 3);
    expect(realSeconds(1000)).toBe(0);
    expect(unitsAtSeconds(CYCLE_S - 1e-6)).toBeCloseTo(CYCLE_UNITS, 3);
  });

  it('gives the fluke-up and the first blow their own slow stretch', () => {
    expect(realSeconds(180) - realSeconds(150)).toBeCloseTo(20, 9);
    expect(realSeconds(400) - realSeconds(180)).toBeCloseTo(520, 9);
    expect(realSeconds(970) - realSeconds(800)).toBeCloseTo(450, 9);
    expect(CYCLE_S - realSeconds(970)).toBeCloseTo(30, 9);
  });

  it('has a constant time-lapse factor inside each segment', () => {
    const expected: [number[], number][] = [
      [[0, 75, 149.9, 1000, 1075], 540 / 150],
      [[150, 165, 179.9], 20 / 30],
      [[180, 300, 399.9], 520 / 220],
      [[400, 600, 799.9], 1680 / 400],
      [[800, 900, 969.9], 450 / 170],
      [[970, 985, 999.9], 1],
    ];
    expected.forEach(([points, factor]) => {
      points.forEach((units) => expect(timeLapseFactor(units)).toBeCloseTo(factor, 9));
    });
  });

  it('finds the phase of a position', () => {
    expect(phaseAt(0)).toBe('breathe');
    expect(phaseAt(399.9)).toBe('descend');
    expect(phaseAt(400)).toBe('hunt');
    expect(phaseAt(1000)).toBe('breathe');
  });

  it('keeps the hunt from swallowing the scrubber', () => {
    expect(timeLapseFactor(600)).toBeGreaterThan(timeLapseFactor(300));
    expect(PHASE_RANGES.hunt.end - PHASE_RANGES.hunt.start).toBeLessThanOrEqual(CYCLE_UNITS * 0.4);
  });

  it('shows the whole cycle in two to three minutes at the default speed', () => {
    const minutes = displayCycleSeconds(SPEED_RANGE.default) / 60;
    expect(minutes).toBeGreaterThanOrEqual(2);
    expect(minutes).toBeLessThanOrEqual(3);
    expect(
      unitsPerSecond(SPEED_RANGE.default) * displayCycleSeconds(SPEED_RANGE.default),
    ).toBeCloseTo(CYCLE_UNITS);
    expect(speedFactor(SPEED_RANGE.default)).toBe(1);
  });

  it('puts the moments in order inside their phases', () => {
    const order = [
      'flukeUp',
      'firstClick',
      'firstBuzz',
      'deepest',
      'lastClick',
      'firstBlow',
    ] as const;
    order
      .slice(1)
      .forEach((id, index) => expect(MOMENTS[id]).toBeGreaterThan(MOMENTS[order[index]]));
    expect(phaseAt(MOMENTS.flukeUp)).toBe('descend');
    expect(phaseAt(MOMENTS.firstBuzz)).toBe('hunt');
    expect(phaseAt(MOMENTS.deepest)).toBe('hunt');
    expect(phaseAt(MOMENTS.lastClick)).toBe('ascend');
    expect(phaseAt(MOMENTS.firstBlow)).toBe('ascend');
  });
});
