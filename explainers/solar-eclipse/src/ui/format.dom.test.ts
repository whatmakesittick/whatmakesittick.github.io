import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { EXPOSURE_RANGE, bestView } from '../model';
import {
  aboutSpeedText,
  exposureText,
  heightText,
  lastsText,
  lightText,
  missText,
  moonDistanceText,
  outcomeText,
  percentText,
  sizeText,
  speedText,
  timeLeftText,
  widthText,
} from './format';
import { initTestLocale } from './testing';

const percent = (value: string) => t('units.percent', { value });

describe('the texts of the numbers', () => {
  beforeAll(() => initTestLocale());

  it('never call the Sun covered whole before it is', () => {
    const shares = [0, 0.004, 0.5, 0.986, 0.9899, 0.99, 0.9987, 0.99999, 1];
    expect(shares.map((share) => percentText(share, false))).toEqual(
      ['0', '0', '50', '98', '98', '99.0', '99.8', '99.9', '99.9'].map(percent),
    );
    expect(percentText(0.99999, true)).toBe(percent('100'));
  });

  it('give the light that is left more digits the less there is', () => {
    expect([1, 0.234, 0.0587, 0.0014, 0.0004].map(lightText)).toEqual(
      ['100', '23', '5.9', '0.1', '0.04'].map(percent),
    );
    expect(lightText(0.00005)).toBe(t('units.almostNone'));
    expect(lightText(0)).toBe(t('units.almostNone'));
  });

  it('round the speed of the spot', () => {
    expect(speedText(2437)).toBe(t('units.kmh', { value: '2,400' }));
    expect(speedText(43_600)).toBe(t('units.kmh', { value: '44,000' }));
    expect(speedText('edge')).toBe(t('units.atEdge'));
    expect(speedText('gone')).toBe(t('units.offEarth'));
    expect(aboutSpeedText(2437)).toBe(t('units.aboutKmh', { value: '2,400' }));
  });

  it('say how long the dark lasts, without a 60th second', () => {
    expect(lastsText(278.6)).toBe(t('units.lasts', { minutes: '4', seconds: '39' }));
    expect(lastsText(119.7)).toBe(t('units.lasts', { minutes: '2', seconds: '0' }));
    expect(lastsText(0)).toBe(t('units.neverDark'));
  });

  it('count down in minutes, then with seconds, then in seconds', () => {
    expect(timeLeftText(1620)).toBe(t('units.minutesOnly', { minutes: '27' }));
    expect(timeLeftText(599.9)).toBe(t('units.minutes', { minutes: '10', seconds: '0' }));
    expect(timeLeftText(330)).toBe(t('units.minutes', { minutes: '5', seconds: '30' }));
    expect(timeLeftText(59.6)).toBe(t('units.minutes', { minutes: '1', seconds: '0' }));
    expect(timeLeftText(12.4)).toBe(t('units.seconds', { seconds: '12' }));
  });

  it('compare the Moon with the Sun', () => {
    expect(sizeText(1.0784)).toBe(t('units.size.wider', { percent: '8' }));
    expect(sizeText(1.004)).toBe(t('units.size.wider', { percent: '0.4' }));
    expect(sizeText(1.0024)).toBe(t('units.size.same'));
    expect(sizeText(0.93)).toBe(t('units.size.narrower', { percent: '7' }));
    expect((['total', 'partial', 'ring'] as const).map(outcomeText)).toEqual(
      ['total', 'sliver', 'ring'].map((id) => t(`units.outcome.${id}`)),
    );
  });

  it('say on which side the shadow misses', () => {
    expect(missText(912)).toBe(t('units.miss.above', { value: '900' }));
    expect(missText(-20_390)).toBe(t('units.miss.below', { value: '20,400' }));
  });

  it('say how high the Sun stands, or that it has set', () => {
    expect(heightText(bestView('aug2', 'luxor'))).toBe(t('units.degrees', { value: '82' }));
    expect(heightText(bestView('last', 'mecca'))).toBe(t('units.sunDown'));
  });

  it('round what nobody can measure to the kilometre', () => {
    expect(widthText(257.7)).toBe(t('units.aboutKilometres', { value: '260' }));
    expect(moonDistanceText(357_390)).toBe(t('units.aboutKilometres', { value: '357,000' }));
  });

  it('have a shutter time for every step of the camera', () => {
    const texts = Array.from({ length: EXPOSURE_RANGE.max + 1 }, (_, step) => exposureText(step));
    expect(new Set(texts).size).toBe(EXPOSURE_RANGE.max + 1);
    expect(texts[0]).toBe(t('units.exposure', { value: '1/1000' }));
    expect(texts.at(-1)).toBe(t('units.exposure', { value: '1' }));
  });
});
