import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import {
  formatAboutKilometres,
  formatAboutMs,
  formatBeamWidth,
  formatChoices,
  formatDegrees,
  formatDelay,
  formatFewest,
  formatInView,
  formatKilometres,
  formatMs,
  formatSeconds,
  formatStrength,
  formatUpDown,
} from './format';
import { initTestLocale } from './testing';

describe('starlink numbers', () => {
  beforeAll(() => initTestLocale());

  it.each([
    [formatMs, 3.202, 'ms', '3.2'],
    [formatUpDown, 3.202, 'ms', '3.2'],
    [formatUpDown, 238.74, 'ms', '239'],
    [formatAboutMs, 50.04, 'aboutMs', '50'],
    [formatKilometres, 35786, 'kilometres', '35,786'],
    [formatDegrees, 55.7, 'degrees', '56'],
    [formatBeamWidth, 2.68, 'aboutDegrees', '2.7'],
    [formatBeamWidth, 2, 'aboutDegrees', '2.0'],
    [formatStrength, 0.826, 'aboutPercent', '85'],
    [formatStrength, 1, 'aboutPercent', '100'],
    [formatDelay, 24.1, 'trillionths', '24'],
    [formatSeconds, 240, 'seconds', '240'],
    [formatFewest, 232, 'atLeast', '230'],
    [formatFewest, 57, 'atLeast', '57'],
  ] as const)('rounds as the reading allows', (format, value, unit, shown) => {
    expect(format(value)).toBe(t(`units.${unit}`, { value: shown }));
  });

  it('rounds a way to the step it is asked for', () => {
    expect(formatKilometres(7246, 100)).toBe(t('units.kilometres', { value: '7,200' }));
    expect(formatAboutKilometres(1682, 100)).toBe(t('units.aboutKilometres', { value: '1,700' }));
    expect(formatAboutKilometres(571.9, 10)).toBe(t('units.aboutKilometres', { value: '570' }));
  });

  it('counts the changes out of all choices', () => {
    expect(formatChoices({ changed: 4, total: 16 })).toBe(
      t('units.changes', { changed: '4', total: '16' }),
    );
  });

  it.each([
    [70.6, '70'],
    [7.5, '10'],
    [7.4, '7'],
    [1, '1'],
  ])('says about how many of %s satellites are in view', (satellites, shown) => {
    expect(formatInView(satellites)).toBe(t('units.about', { value: shown }));
  });

  it('tells a net that is rarely in view from one that never is', () => {
    expect(formatInView(0.82)).toBe(t('units.mostlyNone'));
    expect(formatInView(0)).toBe(t('units.never'));
  });
});
