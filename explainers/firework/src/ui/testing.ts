import { initI18n } from '@core/i18n';
import { chapter, chips, readouts } from '@core/ui/page.testkit';
import en from '../../locales/en.json';
import { AIR_IDS, ANGLE_IDS, CUT_OPTION_IDS, PACKING_IDS, TINT_OPTION_IDS } from '../ids';

export function initTestLocale(): Promise<void> {
  return initI18n({ en: () => Promise.resolve(en) });
}

const FUSE_WIDGET = `<div class="range-widget">
  <label for="fuse-delay"></label><output for="fuse-delay"></output>
  <input id="fuse-delay" type="range" data-control="fuse" min="2" max="9" step="0.1" />
  ${readouts(['fuseHeight', 'fuseSpeed', 'fuseOutcome'])}
</div>`;

export const CHAPTER_MARKUP = [
  chapter('box', [chips('cut', CUT_OPTION_IDS), chips('tint', TINT_OPTION_IDS)]),
  chapter('launch', [
    chips('moment', ['inTube', 'leavesTube', 'climbing']),
    readouts(['launchSpeed', 'launchHeight', 'launchPace']),
  ]),
  chapter('fuse', [chips('moment', ['climbing', 'ballOpen']), FUSE_WIDGET]),
  chapter('round', [
    chips('air', AIR_IDS),
    chips('moment', ['caseBreaks', 'ballOpen']),
    readouts(['roundWidth', 'roundStarSpeed']),
  ]),
  chapter('star', [
    chips('moment', ['starsLit', 'colourChange', 'lastLight']),
    readouts(['starLeft', 'starColour']),
  ]),
  chapter('pattern', [
    chips('packing', PACKING_IDS),
    chips('angle', ANGLE_IDS),
    chips('finale', ['running']),
  ]),
].join('');
