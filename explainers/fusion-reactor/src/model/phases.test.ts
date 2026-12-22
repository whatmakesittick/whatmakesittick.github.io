import { describe, expect, it } from 'vitest';
import { ENDING_IDS, PHASE_IDS } from '../ids';
import {
  CYCLE_UNITS,
  MIDDLE_CLEAR,
  MOMENTS,
  PHASES,
  phaseAt,
  realTimeRate,
  shotClock,
} from './phases';

const STEP = 0.05;

describe('phases', () => {
  it('covers the cycle without a gap', () => {
    expect(PHASES.map(({ id }) => id)).toEqual(PHASE_IDS);
    PHASES.slice(1).forEach(({ start }, index) => expect(start).toBe(PHASES[index].end));
    expect(PHASES[0].start).toBe(0);
    expect(phaseAt(CYCLE_UNITS)).toBe('end');
  });

  it.each(ENDING_IDS)('runs a strictly increasing clock with the %s ending', (ending) => {
    const steps = Math.round(CYCLE_UNITS / STEP);
    for (let step = 1; step <= steps; step += 1) {
      const before = shotClock((step - 1) * STEP, ending);
      expect(shotClock(step * STEP, ending)).toBeGreaterThan(before);
      expect(realTimeRate((step - 1) * STEP, ending)).toBeGreaterThan(0);
    }
  });

  it('meets the real times of the shot', () => {
    expect(shotClock(MOMENTS.firstLight, 'clean')).toBe(0);
    expect(shotClock(MIDDLE_CLEAR, 'clean')).toBeCloseTo(2);
    expect(shotClock(MOMENTS.linesWound, 'clean')).toBeCloseTo(9);
    expect(shotClock(MOMENTS.fullPower, 'clean')).toBe(11);
    expect(shotClock(CYCLE_UNITS, 'clean')).toBe(31);
  });

  it('fits the collapse into milliseconds', () => {
    const lost = shotClock(MOMENTS.currentLost, 'disruption');
    expect(lost - shotClock(MOMENTS.slipStarts, 'disruption')).toBeCloseTo(0.025);
    expect(realTimeRate(MOMENTS.heatLost - 0.5, 'disruption')).toBeCloseTo(0.001);
  });
});
