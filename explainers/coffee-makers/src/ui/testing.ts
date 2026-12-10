import { initI18n } from '@core/i18n';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

const PLACEHOLDER = /\{\{|\}\}/;

export function isFilled(text: string | null | undefined): boolean {
  return Boolean(text) && !PLACEHOLDER.test(text ?? '');
}

function readouts(ids: readonly string[]): string {
  return `<dl>${ids.map((id) => `<div><dd data-readout="${id}"></dd></div>`).join('')}</dl>`;
}

function chips(action: string, values: readonly string[]): string {
  const buttons = values.map(
    (value) =>
      `<button type="button" class="chip" data-action="${action}" data-value="${value}">${value}</button>`,
  );
  return `<div class="chip-row" role="group">${buttons.join('')}</div>`;
}

function range(
  id: string,
  control: string,
  bounds: readonly [number, number, number],
  readoutIds: readonly string[],
): string {
  const [min, max, step] = bounds;
  const input = `<input id="${id}" type="range" data-control="${control}" min="${min}" max="${max}" step="${step}" />`;
  return `<div class="range-widget"><label for="${id}">x</label><output for="${id}"></output>${input}${readouts(readoutIds)}</div>`;
}

function chapter(preset: string, body: readonly string[]): string {
  return `<section class="chapter" data-preset="${preset}">${body.join('')}</section>`;
}

export const CHAPTER_FIXTURE = [
  chapter('job', [chips('machine', ['moka', 'drip', 'espresso'])]),
  chapter('moka', [
    range(
      'boiler-temp',
      'boiler-temp',
      [20, 120, 5],
      ['mokaVapour', 'mokaAir', 'mokaTotal', 'mokaPush'],
    ),
  ]),
  chapter('drip', [
    range('heater-power', 'heater-power', [600, 1600, 50], ['dripFlow', 'dripPotTime']),
  ]),
  chapter('espresso', [
    chips('pathStep', ['tank', 'pump', 'opv', 'boiler', 'valve', 'group', 'cup']),
    readouts(['pathCaption']),
  ]),
  chapter('puck', [
    range('grind', 'grind', [0, 45, 1], ['grindFlow', 'grindShotTime', 'grindVerdict']),
  ]),
  chapter('cup', [
    chips('machine', ['moka', 'drip', 'espresso']),
    readouts([
      'comparePressure',
      'compareTime',
      'compareRatio',
      'compareStrength',
      'compareYield',
      'compareCaffeine',
    ]),
  ]),
].join('');
