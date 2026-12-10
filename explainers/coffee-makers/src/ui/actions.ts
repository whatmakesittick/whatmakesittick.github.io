import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { MACHINE_IDS, PATH_STEP_IDS } from '../ids';
import type { ChapterActionId } from '../ids';
import type { CoffeeStoreState } from '../state';

export const CHAPTER_ACTIONS: Record<ChapterActionId, ChapterAction<CoffeeStoreState>> = {
  machine: {
    run: (state, value) => state.setMachine(parseOption(value, MACHINE_IDS)),
    current: (state) => state.machine,
  },
  pathStep: {
    run: (state, value) => {
      state.setMachine('espresso');
      state.setPathStep(parseOption(value, PATH_STEP_IDS));
      state.pause();
    },
    current: (state) => state.pathStep ?? '',
  },
};
