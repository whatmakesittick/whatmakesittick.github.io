import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import {
  CAPTURE_IDS,
  CITY_IDS,
  FILTER_IDS,
  IMF_IDS,
  LINES_IDS,
  MOMENT_IDS,
  SIGHT_IDS,
  STORM_IDS,
} from '../ids';

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(en) });
}

function rangeWidget(control: string, rows: readonly string[]): string {
  return `<div class="range-widget">
    <label for="${control}-slider"></label><output for="${control}-slider"></output>
    <input id="${control}-slider" type="range" data-control="${control}" />
    ${readouts(rows)}
  </div>`;
}

export const CHAPTER_MARKUP = [
  chapter('curtains', [
    chips('lines', LINES_IDS),
    rangeWidget('stand', ['standAngle', 'standLook']),
  ]),
  chapter('colours', [
    rangeWidget('energy', ['electronSpeed', 'electronHeight', 'electronAir']),
    chips('filter', FILTER_IDS),
  ]),
  chapter('wind', [
    chips('imf', IMF_IDS),
    rangeWidget('wind', ['windTravel', 'windShield', 'windWarning']),
  ]),
  chapter('tail', [
    chips('moment', MOMENT_IDS),
    readouts(['tailSince', 'tailEvent']),
    chips('sight', SIGHT_IDS),
  ]),
  chapter('ring', [
    rangeWidget('kp', ['ringEdge']),
    chips('storm', STORM_IDS),
    chips('city', CITY_IDS),
    readouts(['cityVerdict', 'cityDistance', 'cityAngle']),
  ]),
  chapter('watch', [
    chips('capture', CAPTURE_IDS),
    rangeWidget('exposure', ['eyeSees', 'pictureShows', 'motionShows']),
  ]),
].join('');
