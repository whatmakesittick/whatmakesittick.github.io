import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n, setLanguage } from '@core/i18n';
import en from '../../locales/en.json';
import ja from '../../locales/ja.json';
import zh from '../../locales/zh.json';
import { formatFusion, formatMillionDegrees, formatPower } from './format';

describe('temperature', () => {
  beforeAll(async () => {
    await initI18n({
      en: () => Promise.resolve(en),
      zh: () => Promise.resolve(zh),
      ja: () => Promise.resolve(ja),
    });
  });

  it.each([
    ['en', 0.3, '0.3 million °C'],
    ['en', 200, '200 million °C'],
    ['zh', 27, '2700万°C'],
    ['zh', 200, '2亿°C'],
    ['ja', 27, '2700万°C'],
    ['ja', 200, '2億°C'],
  ] as const)('writes large numbers the way %s counts them', async (language, million, text) => {
    await setLanguage(language);
    expect(formatMillionDegrees(million)).toBe(text);
  });
});

describe('fusion power', () => {
  beforeAll(async () => {
    await initI18n({ en: () => Promise.resolve(en) });
    await setLanguage('en');
  });

  it.each([
    [0, 'none'],
    [0.0004, 'none'],
    [0.0056, 'about 6 kW'],
    [0.215, 'about 200 kW'],
    [0.97, '1 MW'],
    [1.98, '2 MW'],
    [140, '140 MW'],
  ])('writes %s MW in steps a reader can use', (megawatts, text) => {
    expect(formatFusion(megawatts)).toBe(text);
  });

  it('names the heating only while it runs', () => {
    expect(formatPower(0.0056, 0)).toBe('about 6 kW');
    expect(formatPower(0.6, 2)).toBe('about 600 kW, with 2 MW of heating');
    expect(formatPower(140, 11)).toBe('140 MW, with 11 MW of heating');
  });
});
