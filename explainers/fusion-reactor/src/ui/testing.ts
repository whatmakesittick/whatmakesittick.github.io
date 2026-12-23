import { initI18n } from '@core/i18n';
import { chapter } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

function chips(action: string, values: readonly string[]): string {
  return values
    .map((value) => `<button data-action="${action}" data-value="${value}"></button>`)
    .join('');
}

function readouts(ids: readonly string[]): string {
  return ids.map((id) => `<dd data-readout="${id}"></dd>`).join('');
}

const TWIST_WIDGET = `<div class="range-widget">
  <label for="twist-amount"></label><output for="twist-amount"></output>
  <input id="twist-amount" type="range" data-control="twist" min="0" max="1" step="0.01" />
</div>`;

const TEMPERATURE_WIDGET = `<div class="range-widget">
  <label for="temperature"></label><output for="temperature"></output>
  <input id="temperature" type="range" data-control="temperature" min="15" max="200" step="5" />
  ${readouts(['fusionAtTemperature'])}
</div>`;

export const CHAPTER_MARKUP = [
  chapter('trap', [chips('framing', ['parted', 'section', 'closed'])]),
  chapter('leak', [TWIST_WIDGET, readouts(['leakOutcome', 'leakLaps'])]),
  chapter('current', [
    chips('moment', ['currentStarts', 'linesWound']),
    readouts(['currentNow', 'currentTwist']),
  ]),
  chapter('hot', [
    TEMPERATURE_WIDGET,
    chips('moment', ['firstLight', 'clearing', 'fullPower']),
    chips('framing', ['inside', 'parted']),
  ]),
  chapter('meeting', [chips('framing', ['meeting', 'section']), readouts(['fusionNow'])]),
  chapter('slip', [
    chips('ending', ['clean', 'disruption']),
    chips('moment', ['slipStarts', 'wallTouch', 'heatLost', 'currentLost']),
    readouts(['slipPace']),
  ]),
].join('');
