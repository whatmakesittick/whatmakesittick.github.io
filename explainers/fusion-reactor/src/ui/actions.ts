import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { FRAMING_IDS, MOMENT_IDS } from '../ids';
import type { ChapterActionId, FramingId } from '../ids';
import { momentAt } from '../model/playback';
import { FRAMING_PRESETS, PRESETS } from '../state';
import type { FusionStoreState } from '../state';
import { applyEnding, applyTwist, endingOf, twistOf } from './dock';

type Action = ChapterAction<FusionStoreState>;

const NOTHING_CURRENT = '';

export function framingOf({
  preset,
  machine,
}: Pick<FusionStoreState, 'preset' | 'machine'>): FramingId | undefined {
  const { camera, variant } = PRESETS[preset];
  return FRAMING_IDS.find((framing) => {
    const shown = PRESETS[FRAMING_PRESETS[framing]];
    return shown.camera === camera && shown.variant === variant && shown.machine === machine;
  });
}

function unlessCurrent({ run, current }: Required<Action>): Action {
  return {
    run: (state, value) => {
      if (current(state) !== value) run(state, value);
    },
    current,
  };
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  moment: {
    run: (state, value) => state.showMoment(parseOption(value, MOMENT_IDS)),
    current: ({ phase, ending, temperature }) =>
      (temperature === null && momentAt(phase, ending)) || NOTHING_CURRENT,
  },
  framing: unlessCurrent({
    run: (state, value) => state.showFraming(parseOption(value, FRAMING_IDS)),
    current: (state) => framingOf(state) ?? NOTHING_CURRENT,
  }),
  twist: { run: applyTwist, current: twistOf },
  ending: { run: applyEnding, current: endingOf },
};
