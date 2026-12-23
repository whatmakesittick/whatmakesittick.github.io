import { initI18n } from '@core/i18n';
import { chips, chapter, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

function range(id: string, control: string): string {
  return `<div class="range-widget"><div class="range-widget__header"><label for="${id}">${control}</label><output class="number" for="${id}"></output></div><input id="${id}" type="range" class="range" data-control="${control}" /></div>`;
}

const ODORANTS = ['benzaldehyde', 'hexenal', 'linalool', 'eugenol', 'ionone'];

export const CHAPTER_FIXTURE = [
  chapter('tongue', [
    chips('scale', ['head', 'tongue', 'molecules']),
    readouts(['tongueTemp', 'tongueSweet', 'tongueSour', 'tongueCold']),
  ]),
  chapter('routes', [
    chips('nose', ['open', 'pinched']),
    readouts(['routesOrtho', 'routesRetro', 'routesNotice']),
  ]),
  chapter('receptors', [
    chips('sniff', ['mix', ...ODORANTS]),
    readouts(['receptorsFiring', 'receptorsSniffed']),
  ]),
  chapter('cherry', [
    chips('food', ['cherry', 'sweets', 'marzipan']),
    readouts(['cherryMain', 'cherryShare']),
  ]),
  chapter('desk', [
    chips('recipe', ['fruit', 'sweets', 'clear']),
    ...ODORANTS.map((id) => range(`desk-${id}`, id)),
    readouts(['deskSmell', 'deskMatch', 'deskDrops']),
  ]),
  chapter('iceCream', [
    range('ice-serving', 'serving'),
    range('ice-fat', 'fat'),
    readouts(['iceReleased', 'icePeak', 'iceMelted']),
  ]),
].join('');
