import { initI18n } from '@core/i18n';
import { chips, chapter, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';

export const TEST_LOCALE = en;

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(TEST_LOCALE) });
}

function rangeWidget(id: string): string {
  return `<div class="range-widget"><div class="range-widget__header"><label for="${id}">rate</label><output class="number" for="${id}"></output></div><input id="${id}" type="range" class="range" data-control="stepRate" /></div>`;
}

export const CHAPTER_FIXTURE = [
  chapter('stride', [
    chips('pace', ['easy', 'steady', 'fast']),
    readouts([
      'strideSpeed',
      'strideCadence',
      'strideStep',
      'strideSum',
      'stridePhase',
      'strideFloat',
    ]),
  ]),
  chapter('touchdown', [
    rangeWidget('land-step-rate'),
    readouts([
      'landRate',
      'landCadence',
      'landStep',
      'landReach',
      'landKnee',
      'landBrake',
      'landBrakeImpulse',
    ]),
  ]),
  chapter('spring', [
    readouts(['springForce', 'springKnee', 'springPeak', 'springContact', 'springPhase']),
  ]),
  chapter('liftoff', [
    rangeWidget('lift-step-rate'),
    readouts(['liftRate', 'liftBounce', 'liftFlight', 'liftHip', 'liftCadence', 'liftStep']),
  ]),
  chapter('posture', [
    chips('arms', ['swing', 'held']),
    chips('look', ['front', 'above']),
    readouts(['postureLean', 'postureTwist', 'postureElbow', 'postureArm', 'postureArms']),
  ]),
  chapter('pace', [
    chips('pace', ['easy', 'steady', 'fast']),
    readouts([
      'paceSpeed',
      'paceKm',
      'paceCadence',
      'paceStep',
      'paceContact',
      'paceFloat',
      'paceKnee',
      'paceForce',
      'paceLean',
    ]),
  ]),
].join('');
