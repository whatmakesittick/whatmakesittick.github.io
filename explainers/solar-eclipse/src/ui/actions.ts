import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import {
  CITY_IDS,
  DATE_IDS,
  DISTANCE_IDS,
  GAZE_IDS,
  GLASSES_IDS,
  MOMENT_IDS,
  SIGHT_IDS,
  TRACK_IDS,
} from '../ids';
import type { ChapterActionId, GlassesId, MomentId } from '../ids';
import { MOMENT_UNITS, TARIFA_RUN } from '../model';
import { liveRun } from '../state';
import type { EclipseStoreState } from '../state';

type Action = ChapterAction<EclipseStoreState>;

const NOTHING_CURRENT = '';
const AT_THE_MOMENT = 0.05;
const TELESCOPE_AT_TARIFA = liveRun({ ...TARIFA_RUN, sight: 'sun' });

function shownMoment(state: EclipseStoreState): MomentId | undefined {
  if (state.sight !== 'sun' || liveRun(state) !== TELESCOPE_AT_TARIFA) return undefined;
  return MOMENT_IDS.find((id) => Math.abs(state.phase - MOMENT_UNITS[id]) <= AT_THE_MOMENT);
}

function wornGlasses({ sight, view }: EclipseStoreState): GlassesId | undefined {
  if (sight !== 'ground') return undefined;
  return view.glasses ? 'on' : 'off';
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  sight: {
    run: (state, value) => state.setSight(parseOption(value, SIGHT_IDS)),
    current: ({ sight }) => sight,
  },
  distance: {
    run: (state, value) => state.setDistance(parseOption(value, DISTANCE_IDS)),
    current: ({ sight, distance }) => (sight === 'space' ? distance : NOTHING_CURRENT),
  },
  date: {
    run: (state, value) => state.setDate(parseOption(value, DATE_IDS)),
    current: ({ sight, event, moonKm }) =>
      sight === 'sun' && moonKm === null ? event : NOTHING_CURRENT,
  },
  place: {
    run: (state, value) => state.setPlace(parseOption(value, CITY_IDS)),
    current: ({ place }) => place,
  },
  track: {
    run: (state, value) => state.setTrack(parseOption(value, TRACK_IDS)),
    current: ({ event }) => TRACK_IDS.find((id) => id === event) ?? NOTHING_CURRENT,
  },
  gaze: {
    run: (state, value) => state.setGaze(parseOption(value, GAZE_IDS)),
    current: ({ sight, gaze }) => (sight === 'ground' ? gaze : NOTHING_CURRENT),
  },
  glasses: {
    run: (state, value) => state.setGlasses(parseOption(value, GLASSES_IDS)),
    current: (state) => wornGlasses(state) ?? NOTHING_CURRENT,
  },
  moment: {
    run: (state, value) => state.setMoment(parseOption(value, MOMENT_IDS)),
    current: (state) => shownMoment(state) ?? NOTHING_CURRENT,
  },
};
