import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import { ANTENNAS_IDS, HEIGHT_IDS, NET_IDS, RACE_IDS, STAGE_IDS } from '../ids';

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
  chapter('dish', [
    rangeWidget('aim', ['aimDelay', 'aimWidth', 'aimStrength']),
    chips('antennas', ANTENNAS_IDS),
  ]),
  chapter('low', [
    chips('height', HEIGHT_IDS),
    rangeWidget('height', ['heightTrip', 'heightAcross', 'heightFewest']),
  ]),
  chapter('choice', [rangeWidget('sky', ['skyDistance', 'skyElevation', 'skyChanges', 'skyTrip'])]),
  chapter('laser', [chips('race', RACE_IDS), readouts(['raceSpace', 'raceGlass'])]),
  chapter('net', [chips('net', NET_IDS), rangeWidget('latitude', ['netCount', 'netInView'])]),
  chapter('life', [chips('stage', STAGE_IDS), readouts(['stageWhen', 'stageFact'])]),
].join('');
