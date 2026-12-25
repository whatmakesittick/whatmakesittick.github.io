import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { PLACE_IDS } from '../ids';
import {
  formatAnomaly,
  formatDepth,
  formatLevel,
  formatPlace,
  formatPush,
  formatWarmEdge,
  formatWater,
  formatWind,
} from './format';
import { initTestLocale } from './testing';

describe('el nino numbers', () => {
  beforeAll(() => initTestLocale());

  it.each([
    [formatDepth, 74, 'metres', '70'],
    [formatDepth, 75.2, 'metres', '80'],
    [formatPush, 32.4, 'metres', '30'],
    [formatLevel, 42, 'centimetres', '40'],
    [formatWind, 5.46, 'metresPerSecond', '5.5'],
    [formatWind, 0, 'metresPerSecond', '0.0'],
    [formatWater, 17.4, 'degrees', '17'],
  ] as const)('rounds as the reading allows', (format, value, unit, shown) => {
    expect(format(value)).toBe(t(`units.${unit}`, { value: shown }));
  });

  it.each([
    [formatDepth, 4.9],
    [formatPush, 0.4],
    [formatPush, -0.4],
    [formatLevel, 0],
  ] as const)('says none instead of about zero', (format, value) => {
    expect(format(value)).toBe(t('units.none'));
  });

  it('says on which side of normal the surface is', () => {
    expect(formatAnomaly(2.41)).toBe(t('units.above', { value: '2.4' }));
    expect(formatAnomaly(-1.55)).toBe(t('units.below', { value: '1.6' }));
    [0, 0.04, -0.04].forEach((celsius) => expect(formatAnomaly(celsius)).toBe(t('units.normal')));
    expect(formatAnomaly(0.06)).toBe(t('units.above', { value: '0.1' }));
  });

  it('says where the edge of the warm water has moved', () => {
    expect(formatWarmEdge(1063)).toBe(t('units.furtherEast', { value: '1,000' }));
    expect(formatWarmEdge(-900)).toBe(t('units.furtherWest', { value: '1,000' }));
    [0, 240, -240].forEach((kilometres) =>
      expect(formatWarmEdge(kilometres)).toBe(t('units.usualPlace')),
    );
    [9000, 12000].forEach((kilometres) =>
      expect(formatWarmEdge(kilometres)).toBe(t('units.toTheCoast')),
    );
  });

  it('has words for every place, and for none', () => {
    (['placeEffect', 'placeWhen'] as const).forEach((kind) => {
      expect(formatPlace(kind, null)).toBe(t(`units.${kind}.none`));
      const texts = PLACE_IDS.map((place) => formatPlace(kind, place));
      expect(new Set(texts).size).toBe(PLACE_IDS.length);
    });
  });
});
