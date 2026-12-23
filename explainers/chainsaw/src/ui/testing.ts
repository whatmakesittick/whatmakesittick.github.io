import { initI18n } from '@core/i18n';
import { chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

function throttleRange(id: string, ids: readonly string[]): string {
  return `<div class="range-widget"><div class="range-widget__header"><label for="${id}">Throttle</label><output class="number" for="${id}"></output></div><input id="${id}" type="range" class="range" data-control="throttle" />${readouts(ids)}</div>`;
}

export const CHAPTER_FIXTURE = [
  throttleRange('saw-throttle', ['sawRpm', 'sawChain']),
  readouts(['turnTime', 'strokes', 'phaseNow']),
  chips('throttle', ['idle', 'half', 'full']),
  readouts(['throttleOpen', 'crankcase']),
  chips('start', ['cold']),
  readouts(['startStep', 'engineState']),
  throttleRange('clutch-throttle', ['clutchRpm', 'clutchState', 'clutchChain']),
  readouts(['idleRpm', 'engageRpm', 'perTurn', 'oil']),
  readouts(['chainSpeed', 'cuttersPerSecond']),
  chips('kickback', ['strong']),
  chips('brake', ['off', 'on']),
  readouts(['brakeState']),
].join('');
