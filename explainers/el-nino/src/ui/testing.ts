import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import { LINK_IDS, MOMENT_IDS, PLACE_IDS, SHAPE_IDS, WAVES_IDS, YEAR_IDS } from '../ids';

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(en) });
}

export const ENSO_GRAPH =
  '<figure data-graph="enso"><canvas width="320" height="240"></canvas></figure>';

const WIND_WIDGET = `<div class="range-widget">
  <label for="trade-wind"></label><output for="trade-wind"></output>
  <input id="trade-wind" type="range" data-control="wind" min="0" max="7" step="0.5" />
  ${readouts(['windTilt', 'windLevel'])}
</div>`;

export const CHAPTER_MARKUP = [
  chapter('tilt', [chips('shape', SHAPE_IDS), WIND_WIDGET]),
  chapter('cold', [chips('year', YEAR_IDS), readouts(['coldDepth', 'coldBelow'])]),
  chapter('wave', [chips('waves', WAVES_IDS), readouts(['wavePush'])]),
  chapter('loop', [
    chips('link', LINK_IDS),
    readouts(['loopWind', 'loopLayer', 'loopSurface', 'loopEdge']),
  ]),
  chapter('storms', [chips('place', PLACE_IDS), readouts(['placeEffect', 'placeWhen'])]),
  chapter('ending', [
    chips('moment', MOMENT_IDS),
    readouts(['endSurface', 'endLayer']),
    ENSO_GRAPH,
  ]),
].join('');
