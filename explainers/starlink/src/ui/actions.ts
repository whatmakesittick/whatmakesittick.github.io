import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { ANTENNAS_IDS, HEIGHT_IDS, NET_IDS, RACE_IDS, STAGE_IDS } from '../ids';
import type { ChapterActionId } from '../ids';
import { runOf, stageAt } from '../model/clock';
import { HEIGHTS } from '../model/coverage';
import type { StarlinkStoreState } from '../state';

type Action = ChapterAction<StarlinkStoreState>;

const NOTHING_CURRENT = '';

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  antennas: {
    run: (state, value) => state.setAntennas(parseOption(value, ANTENNAS_IDS)),
    current: ({ antennas }) => antennas,
  },
  height: {
    run: (state, value) => state.setHeight(HEIGHTS[parseOption(value, HEIGHT_IDS)]),
    current: ({ height }) => HEIGHT_IDS.find((id) => HEIGHTS[id] === height) ?? NOTHING_CURRENT,
  },
  race: {
    run: (state, value) => state.setRace(parseOption(value, RACE_IDS)),
    current: ({ race }) => race ?? NOTHING_CURRENT,
  },
  net: {
    run: (state, value) => state.setNet(parseOption(value, NET_IDS)),
    current: ({ net }) => net,
  },
  stage: {
    run: (state, value) => state.showStage(parseOption(value, STAGE_IDS)),
    current: (state) => (runOf(state) === 'life' ? stageAt(state.phase) : NOTHING_CURRENT),
  },
};
