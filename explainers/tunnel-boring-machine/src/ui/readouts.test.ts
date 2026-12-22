import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { MOMENTS, OVERHAUL_SPAN, PHASE_RANGES, distanceAt } from '../model';
import { createTunnelStore } from '../state';
import type { TunnelStoreState } from '../state';
import { THEME } from '../theme';
import { formatLength } from './format';
import { TUNNEL_READOUTS } from './readouts';
import { TEST_LOCALE, initTestLocale } from './testing';

const { readouts } = TEST_LOCALE;
const OVERHAUL_S = (OVERHAUL_SPAN[0] + OVERHAUL_SPAN[1]) / 2;
const UNDER_RIVER_S = 78;
const UNDER_LAND_S = 93;
const PRESSURE_STEP_S = 102;
const FACE_CHECK_S = 106;
const IN_SHAFT_S = 160;
const SAMPLE_PHASES = [0, 15, 45, UNDER_RIVER_S, OVERHAUL_S, UNDER_LAND_S, 100, 102, 106, 140, 160];

function stateAt(phase: number, overrides: Partial<TunnelStoreState> = {}): TunnelStoreState {
  return { ...createTunnelStore().getState(), phase, ...overrides };
}

function rowsAt(phase: number, overrides: Partial<TunnelStoreState> = {}): Record<string, string> {
  const state = stateAt(phase, overrides);
  return Object.fromEntries(TUNNEL_READOUTS.map((row) => [row.id, row.value(state)]));
}

function faceTone(phase: number, supportShare: number): string | undefined {
  const row = TUNNEL_READOUTS.find(({ id }) => id === 'facePressure');
  return row?.tone?.(stateAt(phase, { supportShare }));
}

describe('tunnel boring machine gauge', () => {
  beforeAll(() => initTestLocale());

  it('lists the rows of the drive', () => {
    expect(TUNNEL_READOUTS.map((row) => row.id)).toEqual([
      'distance',
      'ring',
      'facePressure',
      'waterPressure',
      'thrust',
      'advance',
    ]);
  });

  it('changes every row with the scrubber', () => {
    const samples = SAMPLE_PHASES.map((phase) => rowsAt(phase));
    TUNNEL_READOUTS.forEach(({ id }) => {
      expect(new Set(samples.map((rows) => rows[id])).size, id).toBeGreaterThan(2);
    });
    samples.forEach((rows) =>
      Object.values(rows).forEach((text) => expect(isFilled(text)).toBe(true)),
    );
  });

  it('reads the push at the deepest point', () => {
    expect(rowsAt(0)).toEqual({
      distance: '6.0 km',
      ring: t('units.pushedOf', { value: '0.0', total: '2' }),
      facePressure: '10.1 bar',
      waterPressure: '8.0 bar',
      thrust: '222 MN',
      advance: '40 mm/min',
    });
    expect(rowsAt(15).ring).toBe(t('units.pushedOf', { value: '1.0', total: '2' }));
  });

  it('counts the pieces in the build and the rings after it', () => {
    expect(rowsAt(45)).toMatchObject({
      ring: t('units.segmentsOf', { count: '5', total: '10' }),
      thrust: '189 MN',
      advance: readouts.stopped,
    });
    expect(rowsAt(MOMENTS.ringClosed + 0.5).ring).toBe(
      t('units.segmentsOf', { count: '10', total: '10' }),
    );
    expect(rowsAt(PHASE_RANGES.climb[0]).ring).toBe(t('units.ringsSince', { count: '1' }));
  });

  it('gives the climb a daily pace and names the overhaul', () => {
    expect(rowsAt(UNDER_RIVER_S).advance).toBe(t('units.metresPerDay', { value: '13.8' }));
    expect(rowsAt(OVERHAUL_S).advance).toBe(readouts.overhaul);
    expect(rowsAt(UNDER_LAND_S).advance).toBe(t('units.metresPerDay', { value: '20.4' }));
  });

  it('steps the slurry down, then reads the drained and the open face', () => {
    expect(rowsAt(PRESSURE_STEP_S).facePressure).toBe('1.9 bar');
    expect(rowsAt(FACE_CHECK_S)).toMatchObject({
      facePressure: readouts.drained,
      advance: readouts.stopped,
    });
    expect(rowsAt(100).waterPressure).toBe('1.7 bar');
    expect(rowsAt(FACE_CHECK_S).waterPressure).toBe(readouts.pumpedDown);
    expect(rowsAt(MOMENTS.headThrough)).toMatchObject({
      facePressure: readouts.faceOpen,
      waterPressure: readouts.pumpedDown,
      advance: '10 mm/min',
    });
  });

  it('reads the distance into the shaft below zero', () => {
    expect(distanceAt(IN_SHAFT_S)).toBeLessThan(0);
    expect(rowsAt(IN_SHAFT_S).distance).toBe(
      t('readouts.inShaft', { value: formatLength(-distanceAt(IN_SHAFT_S)) }),
    );
  });

  it('formats lengths by size', () => {
    expect([formatLength(5998), formatLength(250), formatLength(1.52)]).toEqual([
      '6.0 km',
      '250 m',
      '1.52 m',
    ]);
  });

  it('turns the slurry row to the alert tone only outside the window', () => {
    expect(faceTone(0, 0.3)).toBe(THEME.text);
    expect(faceTone(0, -0.4)).toBe(THEME.alert);
    expect(faceTone(0, 1.4)).toBe(THEME.alert);
    expect(faceTone(PRESSURE_STEP_S, -0.4)).toBe(THEME.text);
  });
});
