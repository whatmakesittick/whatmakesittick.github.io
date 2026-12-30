import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { COUNTDOWN_RANGE, TARIFA_RUN, countdownUnit, secondsAt } from '../model';
import { countdownText, feelText, isOver } from './theDark';
import { initTestLocale } from './testing';

const at = (unit: number) => secondsAt(unit, TARIFA_RUN);
const feel = (id: string) => t(`units.feel.${id}`);

describe('the way into the dark and out of it', () => {
  beforeAll(() => initTestLocale());

  it('counts down to the dark, and says when it is over', () => {
    expect(countdownText(at(countdownUnit(COUNTDOWN_RANGE.min)))).toBe(
      t('units.minutesOnly', { minutes: '27' }),
    );
    expect(countdownText(at(countdownUnit(50)))).toBe(
      t('units.minutes', { minutes: '3', seconds: '23' }),
    );
    expect(countdownText(at(countdownUnit(COUNTDOWN_RANGE.max)))).toBe(t('units.darkNow'));
    expect(countdownText(at(58.9))).toBe(t('units.darkNow'));
    expect(countdownText(at(59.1))).toBe(t('units.darkOver'));
  });

  it('tells what it is like on the way in', () => {
    const units = [2, 21, 27, 40.9, 41.1, 50];
    expect(units.map((unit) => feelText(at(unit)))).toEqual(
      ['unnoticed', 'thin', 'overcast', 'falling', 'twilight', 'twilight'].map(feel),
    );
  });

  it('never says that it gets dark on the way out', () => {
    expect(isOver(at(59.1))).toBe(true);
    const units = [59.1, 73, 79, 99];
    expect(units.map((unit) => feelText(at(unit)))).toEqual(
      ['rising', 'overcast', 'thin', 'after'].map(feel),
    );
  });
});
