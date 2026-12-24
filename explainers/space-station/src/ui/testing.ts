import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(en) });
}

const TEMPERATURE_WIDGET = `<div class="range-widget">
  <label for="radiator-temperature"></label><output for="radiator-temperature"></output>
  <input id="radiator-temperature" type="range" data-control="radiator-temperature" min="-60" max="10" step="5" />
  ${readouts(['wingSent', 'wingBack', 'wingNet'])}
</div>`;

export const CHAPTER_MARKUP = [
  chapter('flask', [chips('moment', ['nightfall', 'sunrise'])]),
  chapter('wall', [chips('framing', ['wall', 'station'])]),
  chapter('box', [chips('framing', ['box', 'station'])]),
  chapter('shine', [
    chips('look', ['infrared', 'normal']),
    chips('moment', ['dayPass', 'nightPass']),
    TEMPERATURE_WIDGET,
  ]),
  chapter('down', [
    chips('moment', ['pumpStops', 'equipmentOff', 'heatMoved']),
    chips('framing', ['loops', 'wall']),
    readouts(['downIn', 'downOut', 'downA']),
  ]),
  chapter('swap', [
    chips('moment', ['linesOff', 'pumpOut', 'spareIn', 'flowReturns']),
    chips('framing', ['site', 'station']),
  ]),
].join('');
