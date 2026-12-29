import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import { ENGINE_IDS, FRAMING_IDS, SEAL_IDS, STAGING_IDS } from '../ids';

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

const CLIMB_CHART = `<figure class="climb-chart">
  <div class="climb-chart__stack" data-stack></div>
  <canvas class="climb-chart__canvas" data-climb-chart role="img"></canvas>
</figure>`;

export const CHAPTER_MARKUP = [
  chapter('cold', [
    rangeWidget('fill', ['fillHydrogen', 'fillOxygen', 'fillRocket']),
    chips('seal', SEAL_IDS),
  ]),
  chapter('boosters', [rangeWidget('burn', ['burnThrust', 'burnShare', 'burnLeft'])]),
  chapter('core', [chips('engine', ENGINE_IDS), readouts(['engineFlights', 'engineStory'])]),
  chapter('keep', [
    chips('staging', STAGING_IDS),
    CLIMB_CHART,
    readouts(['keepMass', 'keepSpeed']),
  ]),
  chapter('moon', [
    rangeWidget('pass', ['passOutcome', 'passPush', 'passBack']),
    chips('framing', FRAMING_IDS),
  ]),
  chapter('home', [rangeWidget('descent', ['descentHeight', 'descentSpeed', 'descentBrake'])]),
].join('');
