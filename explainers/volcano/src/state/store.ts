import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type {
  LookId,
  PresetId,
  RecordId,
  TimedWatchId,
  ViewOptions,
  VolcanoId,
  WatchId,
  WindId,
} from '../ids';
import {
  LAUNCH_RANGE,
  OPENING,
  PIECE_RANGE,
  RECORDS,
  REST_UNITS,
  RIDE_FROM,
  WATCHES,
  depthOf,
  isFountaining,
  speedOf,
  unitAt,
  unitOf,
} from '../model';
import { prefersReducedMotion } from '@core/reducedMotion';
import { BASE_TIMELINE } from '../timeline';
import { minutesOnDay } from './derived';
import { followPlaybackRules } from './playbackRules';
import { PRESETS } from './presets';
import type { ChapterSetup, Preset } from './presets';

export interface VolcanoFields extends ChapterSetup {
  readonly view: ViewOptions;
  readonly preset: PresetId;
  readonly rides: number;
}

export interface VolcanoOwnActions {
  setLook(look: LookId): void;
  setDay(day: number): void;
  setDepth(slider: number): void;
  showWatch(watch: WatchId): void;
  setLaunch(metresPerSecond: number): void;
  showRecord(record: RecordId): void;
  setWind(wind: WindId): void;
  setPiece(step: number): void;
  setVolcano(volcano: VolcanoId): void;
}

export type VolcanoState = PlaybackState & VolcanoFields;
export type VolcanoStoreState = Playback & VolcanoFields & VolcanoOwnActions;
export type VolcanoStore = ExplainerStore<VolcanoStoreState>;

export type Change = Partial<VolcanoStoreState>;

const START_PRESET = 'reservoir' as const satisfies PresetId;
const RECORD_OF_THE_DAY = 'episode42' as const satisfies RecordId;

export const AT_KILAUEA = {
  launchMs: null,
  volcano: 'kilauea',
} as const satisfies Partial<ChapterSetup>;

const FROTH = { look: 'cut', depthM: OPENING.depthM } as const satisfies Partial<ChapterSetup>;

const CALM = { ...AT_KILAUEA, watch: null } as const satisfies Partial<ChapterSetup>;

function restAt(phase: number, { playing, pausedByPreset }: VolcanoStoreState): Change {
  return { phase, playing: false, pausedByPreset: playing || pausedByPreset };
}

function restInTheFountain(state: VolcanoStoreState): Change {
  return restAt(isFountaining(state.phase) ? state.phase : unitOf('peak'), state);
}

function timedWatch(watch: TimedWatchId, state: VolcanoStoreState): Change {
  const { from, still } = WATCHES[watch];
  const clock = prefersReducedMotion()
    ? restAt(still, state)
    : { phase: from, playing: true, pausedByPreset: false };
  return { ...AT_KILAUEA, watch, ...clock };
}

function rideChange(state: VolcanoStoreState): Change {
  if (prefersReducedMotion()) return { ...CALM, ...restAt(REST_UNITS[START_PRESET], state) };
  return {
    ...CALM,
    look: PRESETS[state.preset].setup.look,
    rides: state.rides + 1,
    phase: RIDE_FROM,
    playing: true,
    pausedByPreset: false,
  };
}

function watchChange(watch: WatchId, state: VolcanoStoreState): Change {
  switch (watch) {
    case 'froth':
      return { ...CALM, ...FROTH, ...restAt(unitOf('peak'), state) };
    case 'overflow':
      return { look: 'whole', ...timedWatch(watch, state) };
    case 'stop':
      return timedWatch(watch, state);
    case 'ride':
      return rideChange(state);
  }
}

function launchChange(metresPerSecond: number, state: VolcanoStoreState): Change {
  return { ...CALM, launchMs: metresPerSecond, ...restAt(unitOf('southTop'), state) };
}

function recordChange(record: RecordId, state: VolcanoStoreState): Change {
  const launch = launchChange(speedOf(RECORDS[record]), state);
  return record === RECORD_OF_THE_DAY ? { ...launch, launchMs: null } : launch;
}

function volcanoChange(volcano: VolcanoId, state: VolcanoStoreState): Change {
  if (volcano === 'kilauea') return { ...CALM };
  return { ...CALM, volcano, ...restAt(unitOf('dusk'), state) };
}

function openingState(): Change {
  if (prefersReducedMotion()) return { phase: REST_UNITS[START_PRESET], playing: false };
  return { phase: RIDE_FROM, playing: true };
}

export function createVolcanoStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): VolcanoStore {
  const { view, speed, setup } = PRESETS[START_PRESET];
  const store = createExplainerStore<VolcanoFields & VolcanoOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => ({
        ...setup,
        rides: 0,
        setLook: (look) => set({ look }),
        setDay: (day) => set({ ...CALM, ...restAt(unitAt(minutesOnDay(day)), get()) }),
        setDepth: (slider) =>
          set({ look: 'cut', watch: null, depthM: depthOf(slider), ...restInTheFountain(get()) }),
        showWatch: (watch) => set(watchChange(watch, get())),
        setLaunch: (metresPerSecond) => {
          const { min, max } = LAUNCH_RANGE;
          set(launchChange(clamp(metresPerSecond, min, max), get()));
        },
        showRecord: (record) => set(recordChange(record, get())),
        setWind: (wind) => set({ ...CALM, wind, ...restInTheFountain(get()) }),
        setPiece: (step) => {
          const piece = clamp(step, PIECE_RANGE.min, PIECE_RANGE.max);
          set({ ...CALM, piece, ...restInTheFountain(get()) });
        },
        setVolcano: (volcano) => set(volcanoChange(volcano, get())),
      }),
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { ...openingState(), ...overrides },
  );
  return followPlaybackRules(store);
}
