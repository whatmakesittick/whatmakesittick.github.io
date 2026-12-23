import { initI18n } from '@core/i18n';
import { chips, chapter, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

export function steps(ids: readonly string[]): string {
  const rows = ids.map(
    (id) =>
      `<li data-step="${id}"><span class="step-list__name">${id}</span><span class="step-list__state" data-step-state>Running</span></li>`,
  );
  return `<ol class="step-list" data-steps>${rows.join('')}</ol>`;
}

export const GRAPH =
  '<figure class="clock-graph" data-graph="clock"><canvas class="clock-graph__canvas"></canvas></figure>';

function range(id: string, control: string): string {
  return `<div class="range-widget"><div class="range-widget__header"><label for="${id}">${control}</label><output class="number" for="${id}"></output></div><input id="${id}" type="range" class="range" data-control="${control}" /></div>`;
}

export const CHAPTER_FIXTURE = [
  chapter('pour', [chips('scale', ['beaker', 'molecules']), readouts(['pourClock'])]),
  chapter('slowStep', [steps(['landolt']), readouts(['bisulfiteLeft', 'iodideMade', 'acidMade'])]),
  chapter('invisibleIodine', [
    steps(['landolt', 'dushman', 'eaten']),
    readouts(['iodineLifetime']),
  ]),
  chapter('tippingPoint', [
    chips('scale', ['beaker', 'molecules']),
    GRAPH,
    readouts(['switchAt', 'bisulfiteNow', 'iodineNow', 'pace']),
  ]),
  chapter('starch', [steps(['triiodide', 'helix']), readouts(['helixFill'])]),
  chapter('tuning', [
    range('tuning-iodate', 'iodate'),
    range('tuning-temperature', 'temperature'),
    chips('mix', ['again']),
    GRAPH,
    readouts(['tuningSwitch', 'tuningRatio']),
  ]),
].join('');
