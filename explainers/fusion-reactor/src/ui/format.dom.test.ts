import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n, setLanguage } from '@core/i18n';
import en from '../../locales/en.json';
import ja from '../../locales/ja.json';
import zh from '../../locales/zh.json';
import { formatMillionDegrees } from './format';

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
