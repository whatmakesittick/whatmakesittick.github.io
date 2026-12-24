import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { FRAMING_IDS, MOMENT_IDS } from '../ids';
import type { ChapterActionId, FramingId } from '../ids';
import { momentAt } from '../model/playback';
import { FRAMING_PRESETS, PRESETS } from '../state';
import type { StationStoreState } from '../state';
import { applyLook, lookOf } from './dock';

type Action = ChapterAction<StationStoreState>;

const NOTHING_CURRENT = '';

function framingOf({ preset }: Pick<StationStoreState, 'preset'>): FramingId | undefined {
  const { camera } = PRESETS[preset];
  return FRAMING_IDS.find((framing) => PRESETS[FRAMING_PRESETS[framing]].camera === camera);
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
    current: ({ phase, radiatorTemperature }) =>
      (radiatorTemperature === null && momentAt(phase)) || NOTHING_CURRENT,
  },
  framing: unlessCurrent({
    run: (state, value) => state.showFraming(parseOption(value, FRAMING_IDS)),
    current: (state) => framingOf(state) ?? NOTHING_CURRENT,
  }),
  look: unlessCurrent({ run: applyLook, current: lookOf }),
};
