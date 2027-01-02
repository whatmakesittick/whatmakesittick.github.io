import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type {
  LinkId,
  MomentId,
  OceanChoices,
  PlaceId,
  PresetId,
  ShapeId,
  ViewOptions,
  WavesId,
  YearId,
} from '../ids';
import { CYCLE_MONTHS, MOMENTS } from '../model/calendar';
import { ONE_WAVE_SPAN } from '../model/waves';
import { TRADE_RANGE } from '../model/wind';
import { prefersReducedMotion } from '@core/reducedMotion';
import { BASE_TIMELINE } from '../timeline';
import { followPlaybackRules } from './playbackRules';
import { OPENING_MONTH, PRESETS } from './presets';
import type { Preset } from './presets';

export interface ElNinoFields extends OceanChoices {
  link: LinkId | null;
  place: PlaceId | null;
  view: ViewOptions;
  preset: PresetId;
}

export interface ElNinoOwnActions {
  setYear(year: YearId): void;
  setWaves(waves: WavesId): void;
  setWind(metresPerSecond: number): void;
  setLink(link: LinkId): void;
  showPlace(place: PlaceId): void;
  showMoment(moment: MomentId): void;
  setShape(shape: ShapeId): void;
}

export type ElNinoState = PlaybackState & ElNinoFields;
export type ElNinoStoreState = Playback & ElNinoFields & ElNinoOwnActions;
export type ElNinoStore = ExplainerStore<ElNinoStoreState>;

export type Change = Partial<ElNinoStoreState>;

const START_PRESET = 'tilt' as const satisfies PresetId;

export const PLACE_MONTHS: Readonly<Record<PlaceId, number>> = {
  piura: 14,
  indonesia: 8.5,
  atlantic: 8,
  world: 13,
};

export const WAVE_STILLS: Readonly<Record<WavesId, number>> = { one: 3.2, series: 3.7 };
export const TRADES_BACK_STILL = 17.5;

export const THE_EVENT = {
  year: 'el-nino',
  waves: 'series',
  wind: null,
} as const satisfies OceanChoices;

function resumesLater({ playing, pausedByPreset, phase }: ElNinoStoreState): boolean {
  const ended = phase >= CYCLE_MONTHS && !prefersReducedMotion();
  return playing || pausedByPreset || ended;
}

function restAt(phase: number, state: ElNinoStoreState): Change {
  return { phase, playing: false, pausedByPreset: resumesLater(state) };
}

export function playFrom(phase: number): Change {
  return { phase, playing: true, pausedByPreset: false };
}

function wavesChange(waves: WavesId, state: ElNinoStoreState): Change {
  const seek = prefersReducedMotion()
    ? restAt(WAVE_STILLS[waves], state)
    : playFrom(ONE_WAVE_SPAN.start);
  return { ...THE_EVENT, waves, place: null, ...seek };
}

function windChange(metresPerSecond: number, state: ElNinoStoreState): Change {
  const { min, max } = TRADE_RANGE;
  return { wind: clamp(metresPerSecond, min, max), ...restAt(state.phase, state) };
}

function placeChange(place: PlaceId, state: ElNinoStoreState): Change {
  if (state.place === place) return { place: null };
  return {
    ...THE_EVENT,
    place,
    view: { ...state.view, trueShape: false },
    ...restAt(PLACE_MONTHS[place], state),
  };
}

function momentSeek(moment: MomentId, state: ElNinoStoreState): Change {
  if (moment !== 'tradesReturn') return restAt(MOMENTS[moment], state);
  return prefersReducedMotion() ? restAt(TRADES_BACK_STILL, state) : playFrom(MOMENTS.tradesReturn);
}

function openingState(): Change {
  return { phase: OPENING_MONTH, playing: false, pausedByPreset: !prefersReducedMotion() };
}

export function createElNinoStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): ElNinoStore {
  const { view, speed, setup } = PRESETS[START_PRESET];
  const store = createExplainerStore<ElNinoFields & ElNinoOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => ({
        ...setup,
        setYear: (year) => set({ ...THE_EVENT, year, place: null }),
        setWaves: (waves) => set(wavesChange(waves, get())),
        setWind: (metresPerSecond) => set(windChange(metresPerSecond, get())),
        setLink: (link) => set({ link: get().link === link ? null : link }),
        showPlace: (place) => set(placeChange(place, get())),
        showMoment: (moment) => set({ ...THE_EVENT, place: null, ...momentSeek(moment, get()) }),
        setShape: (shape) => get().setView({ trueShape: shape === 'real' }),
      }),
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { ...openingState(), ...overrides },
  );
  return followPlaybackRules(store, timeline);
}
