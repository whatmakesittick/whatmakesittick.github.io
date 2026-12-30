import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import type { Run } from '../ids';
import { OPENING, TARIFA_RUN, WORLD_RUN } from '../model';
import type { MomentSource } from '../state';
import { atPlace, clockText, gaugeClock } from './clockText';
import { initTestLocale } from './testing';

const ut = (time: string) => t('units.clock.ut', { time });
const local = (time: string) => t('units.clock.local', { time });

function at(phase: number, change: Partial<MomentSource> = {}): MomentSource {
  return { ...OPENING, phase, ...change };
}

describe('the clock', () => {
  beforeAll(() => initTestLocale());

  it('shows the time of the world in space, with the date when it is another day', () => {
    expect(clockText(WORLD_RUN, 26)).toBe(ut('08:47'));
    const last: Run = { ...WORLD_RUN, event: 'last' };
    expect(clockText(last, 50)).toBe(
      t('units.clock.dateUt', { date: '12 August 2026', time: '17:45' }),
    );
    expect(clockText({ ...WORLD_RUN, event: 'jan7' }, 50)).toMatch(/^7 January/);
  });

  it('shows the time of the place, with seconds round the dark', () => {
    expect(clockText(TARIFA_RUN, 22)).toBe(local('10:39'));
    expect(clockText(TARIFA_RUN, 25.9)).toBe(local('10:44'));
    expect(clockText(TARIFA_RUN, 41)).toMatch(/^10:45:\d\d$/);
    expect(clockText(TARIFA_RUN, 74.5)).not.toMatch(/:\d\d:/);
    expect(clockText({ ...TARIFA_RUN, place: 'paris' }, 50)).not.toMatch(/:\d\d:/);
    expect(clockText({ ...TARIFA_RUN, event: 'feb6', place: 'atlantic' }, 50)).toBe(ut('15:59'));
  });

  it('names the place in the gauge, where the clocks are known', () => {
    expect(gaugeClock(at(26))).toBe(atPlace('10:47', 'tarifa'));
    expect(gaugeClock(at(50, { place: 'luxor' }))).toBe(atPlace('13:06', 'luxor'));
    expect(gaugeClock(at(50, { event: 'feb6' }))).toBe(ut('15:59'));
    expect(gaugeClock(at(50, { probeKm: 500 }))).toBe(t('units.clock.marker', { time: '10:06' }));
  });

  it('agrees in the gauge and in the dock at a place', () => {
    [20, 30, 41, 50, 60, 90].forEach((phase) => {
      const state = at(phase, { sight: 'ground' });
      const { time } = { time: clockText(TARIFA_RUN, phase) };
      expect(gaugeClock(state)).toBe(atPlace(time, 'tarifa'));
    });
  });
});
