import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { LINK_IDS, MOMENT_IDS, PLACE_IDS, SHAPE_IDS, WAVES_IDS, YEAR_IDS } from '../ids';
import type { ChapterActionId, MomentId } from '../ids';
import { MOMENTS } from '../model/calendar';
import { runOf } from '../model/ocean';
import { TRADES_BACK_STILL, shownYear } from '../state';
import type { ElNinoStoreState } from '../state';

type Action = ChapterAction<ElNinoStoreState>;

const NOTHING_CURRENT = '';
const ROUNDING = 1e-6;
const AT_THE_MOMENT = 0.05 + ROUNDING;

function isAt(moment: MomentId, { phase, playing }: ElNinoStoreState): boolean {
  if (moment === 'tradesReturn') {
    return phase >= MOMENTS.tradesReturn && phase <= TRADES_BACK_STILL;
  }
  return !playing && Math.abs(phase - MOMENTS[moment]) <= AT_THE_MOMENT;
}

function shownMoment(state: ElNinoStoreState): string {
  if (runOf(state) !== 'event') return NOTHING_CURRENT;
  return MOMENT_IDS.find((moment) => isAt(moment, state)) ?? NOTHING_CURRENT;
}

function shownWaves(state: ElNinoStoreState): string {
  const run = runOf(state);
  return run === 'event' || run === 'oneWave' ? state.waves : NOTHING_CURRENT;
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  shape: {
    run: (state, value) => state.setShape(parseOption(value, SHAPE_IDS)),
    current: ({ view }) => (view.trueShape ? 'real' : 'stretched'),
  },
  year: {
    run: (state, value) => state.setYear(parseOption(value, YEAR_IDS)),
    current: (state) => shownYear(state) ?? NOTHING_CURRENT,
  },
  waves: {
    run: (state, value) => state.setWaves(parseOption(value, WAVES_IDS)),
    current: shownWaves,
  },
  link: {
    run: (state, value) => state.setLink(parseOption(value, LINK_IDS)),
    current: ({ link }) => link ?? NOTHING_CURRENT,
  },
  place: {
    run: (state, value) => state.showPlace(parseOption(value, PLACE_IDS)),
    current: ({ place }) => place ?? NOTHING_CURRENT,
  },
  moment: {
    run: (state, value) => state.showMoment(parseOption(value, MOMENT_IDS)),
    current: shownMoment,
  },
};
