import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { CYCLE } from '../model';
import { clockText, clockTime, steadyClockText } from './clockText';
import { initTestLocale } from './testing';

describe('the clock', () => {
  beforeAll(() => initTestLocale());

  it('shows seconds only while seconds count', () => {
    expect([0, 19.9, 52.1, CYCLE].map(clockTime)).toEqual(
      [0, 19.9, 52.1, CYCLE].map(() => expect.stringMatching(/^\d\d:\d\d$/)),
    );
    expect([20, 22, 38, 52].map(clockTime)).toEqual(
      [20, 22, 38, 52].map(() => expect.stringMatching(/^\d\d:\d\d:\d\d$/)),
    );
    expect(clockTime(22)).toBe('22:50:03');
  });

  it('never runs back', () => {
    const times = Array.from({ length: CYCLE + 1 }, (_, unit) =>
      clockTime(unit).padEnd(8, ':00'),
    ).filter((_, unit) => unit < 20 || unit > 52);
    expect(times).toEqual([...times].sort());
  });

  it('takes the same room all night in the dock', () => {
    const texts = Array.from({ length: CYCLE + 1 }, (_, unit) => steadyClockText(unit));
    expect(new Set(texts.map(({ length }) => length)).size).toBe(1);
    texts.forEach((text, unit) => expect(text.trimEnd()).toBe(clockText(unit)));
    expect(clockText(22)).toBe(t('units.clock', { time: '22:50:03' }));
  });
});
