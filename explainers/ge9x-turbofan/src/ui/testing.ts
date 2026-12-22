import { initI18n } from '@core/i18n';
import { chips, chapter, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

export const CHAPTER_FIXTURE = [
  chapter('fan', [chips('streams', ['both', 'cold', 'hot'])]),
  chapter('compressor', [chips('cutaway', ['closed', 'cutaway'])]),
  chapter('combustor', [chips('cutaway', ['closed', 'cutaway'])]),
  chapter('turbines', [chips('cutaway', ['closed', 'cutaway']), readouts(['fanLive', 'coreLive'])]),
  chapter('thrust', [chips('streams', ['both', 'cold', 'hot'])]),
  chapter('reverse', [
    chips('look', ['starter', 'reverser']),
    chips('reverser', ['stowed', 'deployed']),
    readouts(['thrustLive']),
  ]),
].join('');
