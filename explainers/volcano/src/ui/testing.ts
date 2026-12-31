import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import { RECORD_IDS, TOWER_IDS, VOLCANO_IDS, WIND_IDS } from '../ids';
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

export const TILT_GRAPH =
  '<figure data-graph="tilt"><canvas width="320" height="220"></canvas></figure>';

export const CHAPTER_MARKUP = [
  chapter('reservoir', [rangeWidget('day', ['dayTilt', 'dayRim'])]),
  chapter('gas', [
    rangeWidget('depth', ['depthPressure', 'depthBubbles', 'depthDensity', 'depthState']),
    chips('watch', ['froth', 'overflow']),
  ]),
  chapter('height', [
    rangeWidget('launch', ['launchHeight', 'launchTowers', 'launchAir']),
    chips('launch', RECORD_IDS),
    chips('tower', TOWER_IDS),
  ]),
  chapter('fallout', [
    rangeWidget('piece', ['pieceSize', 'pieceLands', 'pieceFalls']),
    chips('wind', WIND_IDS),
  ]),
  chapter('forecast', [
    chips('watch', ['stop']),
    rangeWidget('forecast', ['forecastTilt', 'forecastWindow', 'forecastReal']),
    TILT_GRAPH,
  ]),
  chapter('others', [
    chips('volcano', VOLCANO_IDS),
    readouts(['columnHeight', 'columnMagma', 'columnWater', 'columnAmount']),
  ]),
].join('');
