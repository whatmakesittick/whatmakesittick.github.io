import { describe, expect, it } from 'vitest';
import { ENDING_IDS } from '../ids';
import type { ShotChoices } from '../ids';
import { fusionPowerAt } from './fusionPower';
import { CYCLE_UNITS, MIDDLE_CLEAR, MOMENTS } from './phases';
import { FULL_POWER, MAX_LIFT_M, shotAt } from './shot';
import { TWIST_AT_FULL_POWER } from './twist';

const CLEAN: ShotChoices = { twist: null, ending: 'clean' };
const DISRUPTED: ShotChoices = { twist: null, ending: 'disruption' };
const NO_TWIST: ShotChoices = { twist: 0, ending: 'clean' };
const STEPS = 720;
const SHARES = ['fill', 'clarity', 'haze', 'edge', 'legs', 'hue', 'bands', 'size'] as const;

describe('shotAt', () => {
  it('starts with an empty chamber', () => {
    const { fill, edge, current, temperature, haze } = shotAt(0, CLEAN);
    expect([fill, edge, current, temperature, haze]).toEqual([0, 0, 0, 0, 0]);
  });

  it('reaches the design values at full power', () => {
    const shot = shotAt(MOMENTS.fullPower, CLEAN);
    expect(shot.current).toBeCloseTo(FULL_POWER.current);
    expect(shot.temperature).toBeCloseTo(FULL_POWER.temperature);
    expect(shot.fusionPower).toBeCloseTo(FULL_POWER.fusion);
    expect(shot.heatingPower).toBeCloseTo(FULL_POWER.heating);
    expect(shot.twist).toBeCloseTo(TWIST_AT_FULL_POWER);
    expect(shot.outcome).toBe('held');
    expect(shot.clarity).toBe(1);
    expect(shot.haze).toBeGreaterThan(0);
  });

  it.each(ENDING_IDS)('keeps every share in range with the %s ending', (ending) => {
    for (let step = 0; step <= STEPS; step += 1) {
      const shot = shotAt((step * CYCLE_UNITS) / STEPS, { twist: null, ending });
      SHARES.forEach((key) => {
        expect(shot[key]).toBeGreaterThanOrEqual(0);
        expect(shot[key]).toBeLessThanOrEqual(1);
      });
    }
  });

  it.each([CLEAN, DISRUPTED, NO_TWIST])('leaves something lit in the last frame', (choices) => {
    const { wallGlow, edge } = shotAt(CYCLE_UNITS, choices);
    expect(Math.max(wallGlow, edge)).toBeGreaterThan(0);
  });

  it('clears the middle by about 10 million degrees', () => {
    const shot = shotAt(MIDDLE_CLEAR, CLEAN);
    expect(shot.clarity).toBe(1);
    expect(shot.temperature).toBeLessThanOrEqual(10);
  });

  it('takes the fusion power from the temperature, with small dips at full power', () => {
    [10, 17, 19.5, 21, 31].forEach((phase) => {
      const { fusionPower, temperature } = shotAt(phase, CLEAN);
      expect(fusionPower).toBeCloseTo(fusionPowerAt(temperature));
    });
    const dips = Array.from({ length: 80 }, (_, step) => shotAt(21 + step / 10, CLEAN).fusionPower);
    expect(Math.min(...dips)).toBeLessThan(0.95 * FULL_POWER.fusion);
    expect(Math.min(...dips)).toBeGreaterThan(0.89 * FULL_POWER.fusion);
  });

  it('changes only the heat and the power for a chosen temperature', () => {
    const design = shotAt(MOMENTS.fullPower, CLEAN);
    const chosen = shotAt(MOMENTS.fullPower, { ...CLEAN, temperature: 50 });
    expect(chosen).toEqual({ ...design, temperature: 50, fusionPower: fusionPowerAt(50) });
  });

  it('lifts the plasma to the wall only in a disruption', () => {
    expect(shotAt(MOMENTS.wallTouch, CLEAN).lift).toBe(0);
    expect(shotAt(MOMENTS.wallTouch, DISRUPTED).lift).toBeCloseTo(MAX_LIFT_M);
  });

  it('loses the heat before the current', () => {
    const shot = shotAt(MOMENTS.heatLost, DISRUPTED);
    expect(shot.temperature).toBeCloseTo(FULL_POWER.temperature * 0.05);
    expect(shot.current).toBeCloseTo(FULL_POWER.current);
    expect(shotAt(MOMENTS.currentLost, DISRUPTED).current).toBeCloseTo(0);
  });

  it('never forms a plasma without a working twist', () => {
    [0, 1].forEach((twist) => {
      const shot = shotAt(MOMENTS.fullPower, { twist, ending: 'clean' });
      expect(shot.current).toBe(0);
      expect(shot.clarity).toBe(0);
      expect(shot.temperature).toBeLessThanOrEqual(1);
      expect(shot.fill).toBeGreaterThan(0);
      expect(shot.lean).toBe(1);
    });
  });
});
