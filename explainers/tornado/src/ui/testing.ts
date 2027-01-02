import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import { CHOSEN_STAND_IDS, RECORD_IDS, SHOWN_MOMENT_IDS, SIGNAL_IDS } from '../ids';
import type { ControlId } from '../ids';

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(en) });
}

function rangeWidget(control: ControlId, rows: readonly string[]): string {
  return `<div class="range-widget">
    <label for="${control}-slider"></label><output for="${control}-slider"></output>
    <input id="${control}-slider" type="range" data-control="${control}" step="1" />
    ${readouts(rows)}
  </div>`;
}

const LEGEND = `<div class="radar-legend">${SIGNAL_IDS.map(
  (signal) => `<p data-signal="${signal}"><span>${signal}</span></p>`,
).join('')}</div>`;

export const CHAPTER_MARKUP = [
  chapter('storm', [
    chips('watch', ['ride']),
    rangeWidget('shear', ['shearKind', 'shearRain', 'shearLife']),
  ]),
  chapter('spin', [rangeWidget('ring', ['ringSpeed', 'ringTurn'])]),
  chapter('funnel', [
    chips('moment', SHOWN_MOMENT_IDS),
    rangeWidget('spread', ['spreadBase', 'spreadFunnel', 'spreadWind']),
  ]),
  chapter('inside', [
    chips('stand', CHOSEN_STAND_IDS),
    rangeWidget('swirl', ['swirlMiddle', 'swirlWidth']),
    chips('record', RECORD_IDS),
    readouts(['recordWidth', 'recordWind', 'recordRating']),
  ]),
  chapter('house', [
    rangeWidget('gust', ['gustStep', 'gustSeen', 'gustPush']),
    chips('watch', ['house']),
  ]),
  chapter('end', [chips('watch', ['end']), readouts(['endWidth', 'endWind'])]),
  chapter('radar', [
    rangeWidget('distance', ['radarHeight', 'radarWidth', 'radarSight']),
    chips('signal', SIGNAL_IDS),
    LEGEND,
  ]),
].join('');
