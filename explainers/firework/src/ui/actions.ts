import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import {
  AIR_IDS,
  ANGLE_IDS,
  CUT_OPTION_IDS,
  MOMENT_IDS,
  PACKING_IDS,
  TINT_OPTION_IDS,
} from '../ids';
import type { ChapterActionId, CutOptionId, TintOptionId } from '../ids';
import { MOMENTS, MOMENT_STILLS } from '../model/phases';
import { momentAt } from '../model/playback';
import { prefersReducedMotion } from '@core/reducedMotion';
import type { FireworkStoreState } from '../state';

type Action = ChapterAction<FireworkStoreState>;

const NOTHING_CURRENT = '';
const RUNNING = 'running';

function unlessCurrent({ run, current }: Required<Action>): Action {
  return {
    run: (state, value) => {
      if (state.finale !== null || current(state) !== value) run(state, value);
    },
    current,
  };
}

function momentsShown(): typeof MOMENTS {
  return prefersReducedMotion() ? MOMENT_STILLS : MOMENTS;
}

function cutOption(cut: boolean): CutOptionId {
  return cut ? 'inside' : 'outside';
}

function tintOption(tint: boolean): TintOptionId {
  return tint ? 'coloured' : 'plain';
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  moment: {
    run: (state, value) => state.showMoment(parseOption(value, MOMENT_IDS)),
    current: ({ phase }) => momentAt(phase, momentsShown()) ?? NOTHING_CURRENT,
  },
  cut: {
    run: (state, value) => state.showInside(parseOption(value, CUT_OPTION_IDS) === 'inside'),
    current: ({ view }) => cutOption(view.cut),
  },
  tint: {
    run: (state, value) => state.showTint(parseOption(value, TINT_OPTION_IDS) === 'coloured'),
    current: ({ view }) => tintOption(view.tint),
  },
  air: unlessCurrent({
    run: (state, value) => state.setAir(parseOption(value, AIR_IDS)),
    current: ({ air }) => air,
  }),
  packing: unlessCurrent({
    run: (state, value) => state.setPacking(parseOption(value, PACKING_IDS)),
    current: ({ packing }) => packing,
  }),
  angle: unlessCurrent({
    run: (state, value) => state.setAngle(parseOption(value, ANGLE_IDS)),
    current: ({ angle }) => angle,
  }),
  finale: {
    run: (state) => state.toggleFinale(),
    current: ({ finale }) => (finale === null ? NOTHING_CURRENT : RUNNING),
  },
};
