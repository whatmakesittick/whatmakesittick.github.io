import { describe, expect, it } from 'vitest';
import type { PulseReading } from '../ids';
import { DAYS_PER_MONTH } from './calendar';
import { EAST_EDGE_E } from './scale';
import {
  FLOAT_HOMES_E,
  KELVIN_DEG_PER_MONTH,
  ONE_WAVE_SPAN,
  PULSES,
  PULSE_COUNT,
  ROSSBY_DEG_PER_MONTH,
  SERIES_BURSTS,
  bump,
  burstWind,
  createPulses,
  floatLon,
  kelvinAcross,
  leadPulse,
  pulseArrival,
  pulseLon,
  pulseShape,
  rossbyAcross,
  writeBurst,
  writePulses,
} from './waves';

const [FIRST_WAVE] = PULSES.oneWave;
const MOST_DRIFT_DEG = 11;

function pulsesAt(run: 'event' | 'oneWave', month: number): PulseReading[] {
  const pulses = createPulses();
  writePulses(pulses, run, month);
  return pulses;
}

describe('waves', () => {
  it('crosses from the burst to the coast in about two months', () => {
    SERIES_BURSTS.slice(0, 3).forEach((burst) => {
      const days = ((EAST_EDGE_E - burst.lonE) / KELVIN_DEG_PER_MONTH) * DAYS_PER_MONTH;
      expect(days).toBeGreaterThan(48);
      expect(days).toBeLessThan(57);
    });
  });

  it('sends the rossby wave west at a third of the speed', () => {
    const wave = PULSES.event.find(({ kind }) => kind === 'rossby');
    if (!wave) throw new Error('No Rossby wave in the event');
    expect(pulseLon(wave, wave.bornMonth + 1)).toBeCloseTo(wave.bornE - ROSSBY_DEG_PER_MONTH);
    expect(ROSSBY_DEG_PER_MONTH * 3).toBeCloseTo(KELVIN_DEG_PER_MONTH);
  });

  it('arrives when it says it does', () => {
    const month = pulseArrival(FIRST_WAVE, 250);
    expect(pulseLon(FIRST_WAVE, month)).toBeCloseTo(250);
  });

  it('pushes the boundary down by 20 to 30 m for one burst', () => {
    const [wave] = pulsesAt('oneWave', 3);
    expect(pulseShape(wave, wave.lonE)).toBeGreaterThanOrEqual(20);
    expect(pulseShape(wave, wave.lonE)).toBeLessThanOrEqual(30);
    expect(pulseShape(wave, wave.lonE + 40)).toBe(0);
  });

  it('starts the single wave with its burst and ends it after the coast', () => {
    expect(ONE_WAVE_SPAN.start).toBeLessThan(FIRST_WAVE.bornMonth);
    expect(pulseArrival(FIRST_WAVE, EAST_EDGE_E)).toBeLessThan(ONE_WAVE_SPAN.end);
    expect(leadPulse(pulsesAt('oneWave', ONE_WAVE_SPAN.start), 'kelvin')).toBeNull();
    expect(leadPulse(pulsesAt('oneWave', 3), 'kelvin')).not.toBeNull();
    expect(leadPulse(pulsesAt('oneWave', ONE_WAVE_SPAN.end), 'kelvin')).toBeNull();
  });

  it('has room for every pulse of every run', () => {
    Object.values(PULSES).forEach((pulses) => {
      expect(pulses.length).toBeLessThanOrEqual(PULSE_COUNT);
    });
  });

  it('blows a burst of 6 to 7 m/s for about one or two weeks', () => {
    const burst = { lonE: 0, strength: 0 };
    writeBurst(burst, 'event', SERIES_BURSTS[0].month);
    expect(burst.lonE).toBe(SERIES_BURSTS[0].lonE);
    expect(burstWind(burst, burst.lonE)).toBeCloseTo(6.5);
    writeBurst(burst, 'normal', SERIES_BURSTS[0].month);
    expect(burst.strength).toBe(0);
  });

  it('leaves the floats far behind the waves', () => {
    FLOAT_HOMES_E.forEach((homeE) => {
      const drift = floatLon(homeE, 'event', 12) - homeE;
      expect(drift).toBeGreaterThanOrEqual(0);
      expect(drift).toBeLessThan(MOST_DRIFT_DEG);
      expect(floatLon(homeE, 'normal', 12)).toBe(homeE);
    });
  });

  it('hugs the equator', () => {
    expect(kelvinAcross(0)).toBe(1);
    expect(kelvinAcross(5)).toBeCloseTo(0.3);
    expect(kelvinAcross(-5)).toBeCloseTo(0.3);
    expect(rossbyAcross(4)).toBeCloseTo(1);
    expect(rossbyAcross(12)).toBe(0);
  });

  it('shapes a pulse as one smooth bump', () => {
    expect(bump(0)).toBe(1);
    expect(bump(0.5)).toBeCloseTo(0.5);
    expect(bump(1)).toBe(0);
  });
});
