import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import {
  CAPTURE_IDS,
  CITY_IDS,
  FILTER_IDS,
  IMF_IDS,
  LINES_IDS,
  MOMENT_IDS,
  SIGHT_IDS,
  STORM_IDS,
} from '../ids';
import type { ChapterActionId, LinesId, MomentId, StormId } from '../ids';
import { MOMENT_UNITS, STORM_KP } from '../model';
import { isSouth } from '../state';
import type { AuroraStoreState } from '../state';

type Action = ChapterAction<AuroraStoreState>;

const NOTHING_CURRENT = '';
const AT_THE_MOMENT = 0.05;

function shownMoment(state: AuroraStoreState): MomentId | undefined {
  if (!isSouth(state)) return undefined;
  return MOMENT_IDS.find((id) => Math.abs(state.phase - MOMENT_UNITS[id]) <= AT_THE_MOMENT);
}

function shownStorm({ sight, kp }: AuroraStoreState): StormId | undefined {
  if (sight !== 'orbit') return undefined;
  if (kp === null) return 'night';
  return kp === STORM_KP ? 'may2024' : undefined;
}

function shownLines({ sight, view }: AuroraStoreState): LinesId | undefined {
  if (sight !== 'ground') return undefined;
  return view.lines ? 'on' : 'off';
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  imf: {
    run: (state, value) => state.setImf(parseOption(value, IMF_IDS)),
    current: ({ imf }) => imf,
  },
  moment: {
    run: (state, value) => state.setMoment(parseOption(value, MOMENT_IDS)),
    current: (state) => shownMoment(state) ?? NOTHING_CURRENT,
  },
  sight: {
    run: (state, value) => state.setSight(parseOption(value, SIGHT_IDS)),
    current: ({ sight }) => sight,
  },
  storm: {
    run: (state, value) => state.setStorm(parseOption(value, STORM_IDS)),
    current: (state) => shownStorm(state) ?? NOTHING_CURRENT,
  },
  city: {
    run: (state, value) => state.setCity(parseOption(value, CITY_IDS)),
    current: ({ city }) => city,
  },
  filter: {
    run: (state, value) => state.setFilter(parseOption(value, FILTER_IDS)),
    current: ({ filter }) => filter,
  },
  lines: {
    run: (state, value) => state.setLines(parseOption(value, LINES_IDS)),
    current: (state) => shownLines(state) ?? NOTHING_CURRENT,
  },
  capture: {
    run: (state, value) => state.setCapture(parseOption(value, CAPTURE_IDS)),
    current: ({ sight, capture }) => (sight === 'ground' ? capture : NOTHING_CURRENT),
  },
};
