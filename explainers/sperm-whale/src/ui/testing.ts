import { initI18n } from '@core/i18n';
import { chips, chapter } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

function readouts(ids: readonly string[]): string {
  return `<dl>${ids.map((id) => `<div><dd data-readout="${id}"></dd></div>`).join('')}</dl>`;
}

function range(id: string, control: string): string {
  return `<div class="range-widget"><label for="${id}">x</label><output for="${id}"></output><input id="${id}" type="range" data-control="${control}" /></div>`;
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
