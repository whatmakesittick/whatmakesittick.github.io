import { initI18n } from '@core/i18n';
import { chapter } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

function chips(action: string, values: readonly string[]): string {
  const buttons = values.map(
    (value) =>
      `<button type="button" class="chip" data-action="${action}" data-value="${value}"></button>`,
  );
  return `<div class="chip-row" role="group">${buttons.join('')}</div>`;
}

function readouts(ids: readonly string[]): string {
  const rows = ids.map((id) => `<div><dt></dt><dd class="number" data-readout="${id}"></dd></div>`);
  return `<dl class="readouts">${rows.join('')}</dl>`;
}

const KNEE_BEND_WIDGET = `<div class="range-widget">
  <div class="range-widget__header">
    <label for="knee-bend"></label><output class="number" for="knee-bend"></output>
  </div>
  <input id="knee-bend" type="range" class="range" data-control="kneeBend" />
</div>`;

export const CHAPTER_MARKUP = [
  chapter('body', [
    chips('focus', ['all', 'rotary', 'linear']),
    chips('framing', ['walker', 'open']),
  ]),
  chapter('knee', [KNEE_BEND_WIDGET, readouts(['kneeTurns', 'kneeLinkPush', 'kneeLeverPush'])]),
  chapter('walk', [
    chips('gait', ['gen2', 'flat']),
    chips('framing', ['side', 'sole']),
    readouts(['walkFeet', 'walkLead']),
  ]),
  chapter('forearm', [readouts(['fingerClose'])]),
  chapter('fit', [
    chips('grip', ['light', 'right']),
    chips('fit', ['clean', 'miss']),
    chips('framing', ['bay', 'eye']),
    readouts(['fitGrip', 'fitNeed']),
  ]),
  chapter('real', [chips('moment', ['kneeFlex', 'awake'])]),
].join('');
