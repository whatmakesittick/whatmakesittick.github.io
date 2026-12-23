import { initI18n } from '@core/i18n';
import chapters from '../../chapters.html?raw';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;
export const CHAPTER_MARKUP = chapters;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}
