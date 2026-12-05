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

export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '');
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

function range(id: string, control: string): string {
  return `<div class="range-widget"><label for="${id}">x</label><output for="${id}"></output><input id="${id}" type="range" data-control="${control}" /></div>`;
}

function chapter(preset: string, body: readonly string[]): string {
  return `<section class="chapter" data-preset="${preset}">${body.join('')}</section>`;
}

export const CHAPTER_FIXTURE = [
  chapter('breath', [
    chips('oxygen', ['whale', 'human']),
    readouts(['oxygenLungs', 'oxygenBlood', 'oxygenMuscle', 'oxygenPerKg']),
  ]),
  chapter('descent', [
    range('probe-depth', 'probeDepth'),
    readouts(['probePressure', 'probeAir', 'probeLight']),
  ]),
  chapter('dark', [
    chips('depthMark', ['freediver', 'tower', 'deepest']),
    readouts(['markDepth', 'markPressure', 'markAir']),
  ]),
  chapter('nose', [
    chips('noseStep', ['lips', 'back', 'bounce', 'forward', 'out']),
    readouts(['noseCaption']),
  ]),
  chapter('hunt', [
    range('echo-range', 'echoRange'),
    readouts(['echoDelay', 'clickGap', 'clickMode']),
  ]),
  chapter('ascent', []),
].join('');
