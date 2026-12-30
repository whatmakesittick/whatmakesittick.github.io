import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { DAY, HOUR, MINUTE, MOMENTS, REAL_PASS, outcomeOf } from '../model';
import {
  clockText,
  formatCutoffMass,
  formatCutoffSpeed,
  formatFillTime,
  formatFuelLeft,
  formatHeight,
  formatKilometres,
  formatMass,
  formatOutcome,
  formatPush,
  formatSeconds,
  formatShare,
  formatSpeed,
  formatTank,
  formatThrust,
  formatToSplash,
} from './format';
import { initTestLocale } from './testing';

const clock = (id: string, values: Record<string, string>) => t(`units.clock.${id}`, values);

describe('artemis numbers', () => {
  beforeAll(() => initTestLocale());

  it.each([
    [formatHeight, 0, 'kilometres', '0.0'],
    [formatHeight, 9.94, 'kilometres', '9.9'],
    [formatHeight, 9.96, 'kilometres', '10'],
    [formatHeight, 156.4, 'kilometres', '156'],
    [formatHeight, 406_771, 'kilometres', '406,800'],
    [formatKilometres, 6545, 'kilometres', '6,545'],
    [formatSpeed, 30.2, 'kmh', '30'],
    [formatSpeed, 794, 'kmh', '790'],
    [formatSpeed, 28_422, 'kmh', '28,400'],
    [formatMass, 2603, 'tonnes', '2,600'],
    [formatMass, 183.8, 'tonnes', '184'],
    [formatMass, 9.31, 'tonnes', '9.3'],
    [formatSeconds, 70.4, 'seconds', '70'],
    [formatThrust, 29_430, 'aboutKilonewtons', '29,400'],
    [formatShare, 0.803, 'aboutPercent', '80'],
    [formatFuelLeft, 1253.7, 'aboutTonnes', '1,250'],
    [formatCutoffMass, 183.8, 'aboutTonnes', '184'],
    [formatCutoffSpeed, 19_449, 'aboutKmh', '19,400'],
  ] as const)('rounds as far as the reading is known', (format, value, unit, shown) => {
    expect(format(value)).toBe(t(`units.${unit}`, { value: shown }));
  });

  it('counts down to the liftoff and never shows zero before it', () => {
    expect(clockText(-(9 * HOUR + 14 * MINUTE))).toBe(
      clock('toHours', { hours: '9', minutes: '14' }),
    );
    expect(clockText(-HOUR)).toBe(clock('toMinutes', { minutes: '60' }));
    expect(clockText(-MINUTE)).toBe(clock('toSeconds', { seconds: '60' }));
    expect(clockText(-0.2)).toBe(clock('toSeconds', { seconds: '1' }));
  });

  it('counts the flight in seconds, minutes, hours and days', () => {
    expect(clockText(0)).toBe(clock('seconds', { seconds: '0' }));
    expect(clockText(MOMENTS.boosters)).toBe(clock('minutes', { minutes: '2', seconds: '9' }));
    expect(clockText(DAY - 1)).toBe(clock('hours', { hours: '23', minutes: '59' }));
    expect(clockText(MOMENTS.splash)).toBe(clock('days', { days: '9', hours: '1' }));
  });

  it('says how full a tank is and how long the filling took', () => {
    expect(formatTank(71.9, 143.8)).toBe(t('units.tank', { value: '72', percent: '50' }));
    expect(formatFillTime(256)).toBe(t('units.duration', { hours: '4', minutes: '16' }));
  });

  it('counts down to the splash and ends in the water', () => {
    expect(formatToSplash(867)).toBe(t('units.toSplash', { minutes: '14', seconds: '27' }));
    [0.4, 0, -3].forEach((left) => expect(formatToSplash(left)).toBe(t('units.inWater')));
  });

  it('has words for each end of the way round the Moon', () => {
    expect(formatOutcome(outcomeOf(REAL_PASS))).toBe(t('units.outcome.home'));
    expect(formatOutcome({ kind: 'miss', missKm: 2873 })).toBe(
      t('units.outcome.miss', { value: '2,900' }),
    );
    expect(formatOutcome({ kind: 'steep', angleDeg: 31.6 })).toBe(
      t('units.outcome.steep', { value: '32' }),
    );
  });

  it('compares the big push with the real one', () => {
    expect(formatPush(0)).toBe(t('units.push.same'));
    expect(formatPush(-9.46)).toBe(t('units.push.slower', { value: '9.5' }));
    expect(formatPush(1.8)).toBe(t('units.push.faster', { value: '1.8' }));
  });
});
