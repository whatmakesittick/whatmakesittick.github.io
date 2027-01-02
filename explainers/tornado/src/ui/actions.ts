import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { CHOSEN_STAND_IDS, RECORD_IDS, SHOWN_MOMENT_IDS, SIGNAL_IDS, WATCH_IDS } from '../ids';
import type { ChapterActionId } from '../ids';
import { shownMomentAt } from '../model/clock';
import { DAY_SPREAD_C } from '../model/funnel';
import type { TornadoStoreState } from '../state';

type Action = ChapterAction<TornadoStoreState>;

const NOTHING_CURRENT = '';

function shownMoment({ held, spreadC, phase }: TornadoStoreState): string {
  if (!held || spreadC !== DAY_SPREAD_C) return NOTHING_CURRENT;
  return shownMomentAt(phase) ?? NOTHING_CURRENT;
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  watch: {
    run: (state, value) => state.showWatch(parseOption(value, WATCH_IDS)),
  },
  moment: {
    run: (state, value) => state.showMoment(parseOption(value, SHOWN_MOMENT_IDS)),
    current: shownMoment,
  },
  stand: {
    run: (state, value) => state.setStand(parseOption(value, CHOSEN_STAND_IDS)),
    current: ({ stand }) => (stand === 'compare' ? NOTHING_CURRENT : stand),
  },
  record: {
    run: (state, value) => state.setRecord(parseOption(value, RECORD_IDS)),
    current: ({ stand, record }) => (stand === 'compare' ? record : NOTHING_CURRENT),
  },
  signal: {
    run: (state, value) => state.setSignal(parseOption(value, SIGNAL_IDS)),
    current: ({ signal }) => signal,
  },
};
