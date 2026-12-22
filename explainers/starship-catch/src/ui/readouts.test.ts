import { beforeAll, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { MOMENTS, ORBIT } from '../model';
import { createStarshipCatchStore } from '../state';
import { STARSHIP_CATCH_READOUTS } from './readouts';
import { TEST_LOCALE, initTestLocale } from './testing';

const { readouts } = TEST_LOCALE;
const SAMPLE_PHASES = [0, 20, 33, 40, 50, 56, 60, 69, 75, 90, 99, 105];

function rowsAt(phase: number): Record<string, string> {
  const state = { ...createStarshipCatchStore().getState(), phase };
  return Object.fromEntries(STARSHIP_CATCH_READOUTS.map((row) => [row.id, row.value(state)]));
}

describe('starship catch gauge', () => {
  beforeAll(() => initTestLocale());

  it('labels the load as an estimate', () => {
    expect(STARSHIP_CATCH_READOUTS.map((row) => row.id)).toEqual([
      'height',
      'speed',
      'engines',
      'toCatch',
      'load',
    ]);
    expect(readouts.load).toMatch(/estimate/);
  });

  it('changes every row with the scrubber', () => {
    const samples = SAMPLE_PHASES.map(rowsAt);
    STARSHIP_CATCH_READOUTS.forEach(({ id }) => {
      expect(new Set(samples.map((rows) => rows[id])).size).toBeGreaterThan(2);
    });
    samples.forEach((rows) =>
      Object.values(rows).forEach((text) => expect(isFilled(text)).toBe(true)),
    );
  });

  it('reads the fall, the burn, the gap and the catch', () => {
    expect(rowsAt(0)).toMatchObject({ height: '23.1 km', speed: '4,368 km/h', engines: '0 of 33' });
    expect(rowsAt(MOMENTS.relight + 1).engines).toBe('13 of 33');
    expect(rowsAt(MOMENTS.threeEngines + 1).engines).toBe('3 of 33');
    expect(rowsAt(ORBIT.start)).toMatchObject({
      height: readouts.inOrbit,
      speed: readouts.inOrbit,
      toCatch: '22 h 25 min',
      load: '0 t',
    });
    expect(rowsAt(MOMENTS.caught + 1)).toMatchObject({
      toCatch: readouts.caught,
      load: '100 to 175 t',
    });
    expect(rowsAt(MOMENTS.shipCaught + 1).load).toBe('43 to 66 t');
    expect(rowsAt(MOMENTS.flipStart).engines).toBe('3 of 3 sea-level');
  });
});
