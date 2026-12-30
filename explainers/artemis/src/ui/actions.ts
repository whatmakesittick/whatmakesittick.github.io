import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { ENGINE_IDS, FRAMING_IDS, SEAL_IDS, STAGING_IDS } from '../ids';
import type { ChapterActionId } from '../ids';
import type { ArtemisStoreState } from '../state';

type Action = ChapterAction<ArtemisStoreState>;

const NOTHING_CURRENT = '';

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  seal: {
    run: (state, value) => state.setSeal(parseOption(value, SEAL_IDS)),
    current: ({ detail, engine, seal }) => (detail && engine === null ? seal : NOTHING_CURRENT),
  },
  engine: {
    run: (state, value) => state.setEngine(parseOption(value, ENGINE_IDS)),
    current: ({ engine }) => engine ?? NOTHING_CURRENT,
  },
  staging: {
    run: (state, value) => state.setStaging(parseOption(value, STAGING_IDS)),
    current: ({ staging }) => staging,
  },
  framing: {
    run: (state, value) => state.setFraming(parseOption(value, FRAMING_IDS)),
    current: ({ framing }) => framing,
  },
};
