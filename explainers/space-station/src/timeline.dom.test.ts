import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import { THEME } from './theme';
import { STATION_TIMELINE, describePhase, formatPhase } from './timeline';
import { initTestLocale } from './ui/testing';

describe('space station timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs once over 126 units in six toned phases', () => {
    expect(STATION_TIMELINE).toMatchObject({
      cycle: 126,
      loop: false,
      step: 0.05,
      nudge: { fine: 0.25, coarse: 1 },
      speed: { min: 0.1, max: 2, step: 0.05 },
    });
    expect(STATION_TIMELINE.phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(STATION_TIMELINE.phases[3]).toMatchObject({
      start: 75,
      end: 95,
      labelKey: 'timeline.phase.remove',
      jumpLabelKey: 'timeline.jump.remove',
      tone: THEME.phase.remove,
    });
    expect(STATION_TIMELINE.rate(0.5)).toBe(0.5);
  });

  it('reads the repair clock in the words of the moment', () => {
    const clock = (key: string, values: Record<string, string> = {}) =>
      t('timeline.value', { clock: t(key, values) });
    expect(formatPhase(0)).toBe(clock('timeline.before'));
    expect(formatPhase(51)).toBe(clock('units.minutes', { value: '10' }));
    expect(formatPhase(60)).toBe(clock('units.hours', { value: '4' }));
    expect(formatPhase(70)).toBe(clock('units.day', { day: '3' }));
    expect(formatPhase(75)).toBe(clock('units.walk', { day: '10', hours: '0', minutes: '00' }));
    expect(formatPhase(126)).toBe(clock('units.day', { day: '14' }));
  });

  it('describes every phase in its own words', () => {
    const starts = STATION_TIMELINE.phases.map(({ start }) => describePhase(start));
    expect(new Set(starts).size).toBe(PHASE_IDS.length);
  });

  it('names the normal speed instead of multiplying by one', () => {
    const { speed } = STATION_TIMELINE;
    expect(speed?.describe?.(1)).toBe(t('timeline.speedNormal'));
    expect(speed?.describe?.(0.5)).toBe(t('timeline.speedDescribe', { seconds: '40' }));
    expect(speed?.format?.(0.25)).toContain('0.25');
  });
});
