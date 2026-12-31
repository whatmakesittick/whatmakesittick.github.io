import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { RECORD_IDS, TOWER_IDS, VOLCANO_IDS, WATCH_IDS, WIND_IDS } from '../ids';
import type { ChapterActionId } from '../ids';
import { RECORDS, viewOf, watchedNow } from '../model';
import { southFountainM } from '../state';
import type { VolcanoStoreState } from '../state';

type Action = ChapterAction<VolcanoStoreState>;

const NOTHING_CURRENT = '';
const AS_HIGH_M = 3;

function shownWatch(state: VolcanoStoreState): string {
  if (state.watch !== null && watchedNow(state, state.phase)) return state.watch;
  return viewOf(state, state.phase) === 'pipe' ? 'froth' : NOTHING_CURRENT;
}

function shownRecord(state: VolcanoStoreState): string {
  const heightM = southFountainM(state);
  const record = RECORD_IDS.find((id) => Math.abs(RECORDS[id] - heightM) <= AS_HIGH_M);
  return record ?? NOTHING_CURRENT;
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  watch: {
    run: (state, value) => state.showWatch(parseOption(value, WATCH_IDS)),
    current: shownWatch,
  },
  launch: {
    run: (state, value) => state.showRecord(parseOption(value, RECORD_IDS)),
    current: shownRecord,
  },
  tower: {
    run: (state, value) => state.setTower(parseOption(value, TOWER_IDS)),
    current: ({ tower }) => tower,
  },
  wind: {
    run: (state, value) => state.setWind(parseOption(value, WIND_IDS)),
    current: ({ wind }) => wind,
  },
  volcano: {
    run: (state, value) => state.setVolcano(parseOption(value, VOLCANO_IDS)),
    current: ({ volcano }) => volcano,
  },
};
