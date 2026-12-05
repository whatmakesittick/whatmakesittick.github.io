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

  it('finds the phase of a position', () => {
    expect(phaseAt(0)).toBe('breathe');
    expect(phaseAt(399.9)).toBe('descend');
    expect(phaseAt(400)).toBe('hunt');
    expect(phaseAt(1000)).toBe('breathe');
  });

  it('keeps the hunt from swallowing the scrubber', () => {
    expect(timeLapseFactor('hunt')).toBeGreaterThan(timeLapseFactor('descend'));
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
