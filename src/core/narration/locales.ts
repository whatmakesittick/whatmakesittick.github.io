import { DEFAULT_LANGUAGE } from '../i18n/languages';
import { loadersByLanguage } from '../i18n/loader';
import type { Dictionary, LocaleLoaders } from '../i18n/resources';
import en from './locales/en.json';

export const NARRATION_LOCALES: LocaleLoaders = {
  ...loadersByLanguage(
    import.meta.glob<Dictionary>(['./locales/*.json', '!./locales/en.json'], {
      import: 'default',
    }),
  ),
  [DEFAULT_LANGUAGE]: () => Promise.resolve(en),
};
