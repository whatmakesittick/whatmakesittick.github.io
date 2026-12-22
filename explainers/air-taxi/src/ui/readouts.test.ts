import { beforeAll, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { MOMENTS } from '../model';
import { createAirTaxiStore } from '../state';
import type { AirTaxiStoreState } from '../state';
import { AIR_TAXI_READOUTS } from './readouts';
import { TEST_LOCALE, initTestLocale } from './testing';

const { readouts, units } = TEST_LOCALE;
const SAMPLE_PHASES = [0, 3, 10, 27, 38, 44.45, 50, 60, 68, 74, 82, 90, 102, 126, 159, 167];

function rowsAt(phase: number, choices: Partial<AirTaxiStoreState> = {}): Record<string, string> {
  const state = { ...createAirTaxiStore().getState(), phase, ...choices };
  return Object.fromEntries(AIR_TAXI_READOUTS.map((row) => [row.id, row.value(state)]));
}

describe('air taxi gauge', () => {
  beforeAll(() => initTestLocale());

  it('shows speed, tilt, rpm, height and the wing share as an estimate', () => {
    expect(AIR_TAXI_READOUTS.map((row) => row.id)).toEqual([
      'speed',
      'tilt',
      'rpm',
      'height',
      'wingShare',
    ]);
    expect(readouts.wingShare).toMatch(/estimate/);
  });

  it('changes every row with the scrubber', () => {
    const samples = SAMPLE_PHASES.map((phase) => rowsAt(phase));
    AIR_TAXI_READOUTS.forEach(({ id }) => {
      expect(new Set(samples.map((rows) => rows[id])).size, id).toBeGreaterThan(2);
    });
    samples.forEach((rows) =>
      Object.values(rows).forEach((text) => expect(isFilled(text)).toBe(true)),
    );
  });

  it('reads the pad, the climb, the wing and the cruise', () => {
    expect(rowsAt(0)).toEqual({
      speed: '0 km/h',
      tilt: units.tiltUp,
      rpm: '0 rpm',
      height: '0 m',
      wingShare: '0 %',
    });
    expect(rowsAt(38)).toEqual({
      speed: '70 km/h',
      tilt: '60°',
      rpm: '630 rpm',
      height: '28 m',
      wingShare: '28 %',
    });
    expect(rowsAt(MOMENTS.halfOnWing).wingShare).toBe('50 %');
    expect(rowsAt(MOMENTS.propsForward)).toMatchObject({
      tilt: units.tiltForward,
      wingShare: '100 %',
    });
    expect(rowsAt(82)).toMatchObject({ speed: '192 km/h', rpm: '280 rpm', height: '450 m' });
  });

  it('averages the four working propellers and follows the early tilt', () => {
    expect(rowsAt(16, { propellers: 'twoStopped' }).rpm).toBe('860 rpm, average of four');
    expect(rowsAt(38, { earlyTilt: 30 })).toMatchObject({ tilt: '30°', height: '18 m' });
  });

  it('fills the wing meter with the wing share', () => {
    const meter = AIR_TAXI_READOUTS.find((row) => row.id === 'wingShare')?.meter;
    const state = { ...createAirTaxiStore().getState(), phase: MOMENTS.halfOnWing };
    expect(meter?.share(state)).toBeCloseTo(0.5, 2);
  });
});
