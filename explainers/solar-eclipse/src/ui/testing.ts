import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import {
  CITY_IDS,
  DATE_IDS,
  DISTANCE_IDS,
  GAZE_IDS,
  GLASSES_IDS,
  MOMENT_IDS,
  SIGHT_IDS,
  TRACK_IDS,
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
  chapter('shadow', [
    rangeWidget('probe', ['probeCovered', 'probeWhere']),
    chips('distance', DISTANCE_IDS),
    chips('sight', SIGHT_IDS),
  ]),
  chapter('discs', [rangeWidget('moon', ['moonSize', 'moonOutcome']), chips('date', DATE_IDS)]),
  chapter('months', [rangeWidget('month', ['monthMiss', 'monthResult'])]),
  chapter('track', [
    chips('place', CITY_IDS),
    readouts(['placeDark', 'placeCovered', 'placeTime', 'placeHeight']),
    chips('track', TRACK_IDS),
    readouts(['trackLongest', 'trackWidth', 'trackSpeed', 'trackMoon']),
  ]),
  chapter('ground', [
    rangeWidget('countdown', [
      'countdownCovered',
      'countdownLight',
      'countdownFeel',
      'countdownGlasses',
    ]),
    chips('gaze', GAZE_IDS),
    chips('glasses', GLASSES_IDS),
  ]),
  chapter('corona', [
    chips('moment', MOMENT_IDS),
    rangeWidget('exposure', ['exposureShows', 'exposureLost', 'exposureGlasses']),
  ]),
].join('');
