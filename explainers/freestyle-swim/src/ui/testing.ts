import { initI18n } from '@core/i18n';
import { chips, chapter, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

const RANGE_WIDGET =
  '<div class="range-widget"><div class="range-widget__header"><label for="drag-speed">speed</label><output class="number" for="drag-speed"></output></div><input id="drag-speed" type="range" class="range" data-control="whatIfSpeed" /></div>';

export const CHAPTER_FIXTURE = [
  chapter('stroke', [
    chips('pace', ['easy', 'middle', 'sprint']),
    readouts(['strokeSpeed', 'strokeRate', 'strokeLength', 'strokeSum', 'strokePhase']),
  ]),
  chapter('catch', [readouts(['catchElbow', 'catchDepth', 'catchPhase'])]),
  chapter('pull', [readouts(['pullForce', 'pullHandSpeed', 'pullPhase'])]),
  chapter('roll', [
    chips('breath', ['none', 'right']),
    readouts(['rollShoulder', 'rollHip', 'rollSide', 'rollBreath']),
  ]),
  chapter('kick', [
    chips('kick', ['two', 'six']),
    readouts(['kickPattern', 'kickBeats', 'kickLeg']),
  ]),
  chapter('drag', [
    chips('head', ['down', 'up']),
    RANGE_WIDGET,
    readouts(['dragNow', 'dragAt', 'powerAt', 'gapNow', 'gapEasy', 'gapMiddle', 'gapSprint']),
  ]),
].join('');
