import { initI18n } from '@core/i18n';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

export function thrustText(value: number, max: number): string {
  return TEST_LOCALE.units.thrustOf
    .replace('{{value}}', String(value))
    .replace('{{max}}', String(max));
}
