import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { ENDING_IDS, TWIST_OPTION_IDS } from '../ids';
import type { TwistOptionId, ViewId } from '../ids';
import { TWIST_SLIDER, fieldTwist, trapOutcome } from '../model/twist';
import { PRESETS } from '../state';
import type { FusionStoreState } from '../state';
import { FIELD_LINES_ICON, LABELS_ICON, MAGNETS_ICON, PARTICLES_ICON, PLASMA_ICON } from './icons';

const UNWOUND = 0;

export function twistOf({ twist }: Pick<FusionStoreState, 'twist'>): TwistOptionId {
  if (twist === null) return 'on';
  return trapOutcome(fieldTwist(twist)) === 'lost' ? 'off' : 'on';
}

function woundTwist({ preset }: FusionStoreState): number | null {
  const chapterSetsTwist = typeof PRESETS[preset].setup?.twist === 'number';
  return chapterSetsTwist ? TWIST_SLIDER.atFullPower : null;
}

export function applyTwist(state: FusionStoreState, value: string): void {
  const option = parseOption(value, TWIST_OPTION_IDS);
  state.setTwist(option === 'off' ? UNWOUND : woundTwist(state));
}

export function endingOf({ ending }: Pick<FusionStoreState, 'ending'>): string {
  return ending;
}

export function applyEnding(state: FusionStoreState, value: string): void {
  state.setEnding(parseOption(value, ENDING_IDS));
}

export const FUSION_CHOICES: readonly Choice<FusionStoreState>[] = [
  {
    id: 'twist',
    labelKey: 'controls.twist',
    shortcut: 'T',
    options: TWIST_OPTION_IDS.map((id) => ({
      value: id,
      labelKey: `controls.twistOptions.${id}`,
    })),
    select: twistOf,
    apply: applyTwist,
  },
  {
    id: 'ending',
    labelKey: 'controls.ending',
    shortcut: 'E',
    options: ENDING_IDS.map((id) => ({
      value: id,
      labelKey: `controls.endingOptions.${id}`,
    })),
    select: endingOf,
    apply: applyEnding,
  },
];

function viewToggle(view: ViewId, shortcut: string, icon: string): ViewToggle {
  return {
    view,
    shortcut,
    nameKey: `controls.views.${view}.name`,
    shortKey: `controls.views.${view}.short`,
    hintKey: `controls.views.${view}.hint`,
    icon,
  };
}

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('magnets', 'M', MAGNETS_ICON),
  viewToggle('plasma', 'P', PLASMA_ICON),
  viewToggle('fieldLines', 'F', FIELD_LINES_ICON),
  viewToggle('particles', 'C', PARTICLES_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
