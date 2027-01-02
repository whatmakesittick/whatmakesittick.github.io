import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type { AntennasId, NetId, PresetId, RaceId, RouteId, StageId, ViewOptions } from '../ids';
import { AIM_RANGE } from '../model/beam';
import { CYCLE, STAGES } from '../model/clock';
import { LATITUDE_RANGE } from '../model/constellation';
import { HEIGHT_RANGE } from '../model/coverage';
import { raceTimes } from '../model/race';
import { SKY_RANGE } from '../model/schedule';
import { prefersReducedMotion } from '@core/reducedMotion';
import { BASE_TIMELINE } from '../timeline';
import { followPlaybackRules } from './playbackRules';
import { PRESETS, TRIP_START, TRIP_STILL } from './presets';
import type { ChapterSetup, Preset } from './presets';

export interface StarlinkFields extends ChapterSetup {
  view: ViewOptions;
  preset: PresetId;
}

export interface StarlinkOwnActions {
  setRoute(route: RouteId): void;
  setAim(degrees: number): void;
  setAntennas(antennas: AntennasId): void;
  setHeight(kilometres: number): void;
  setSky(seconds: number): void;
  setNet(net: NetId): void;
  setLatitude(degrees: number): void;
  setRace(race: RaceId): void;
  showStage(stage: StageId): void;
}

export type StarlinkState = PlaybackState & StarlinkFields;
export type StarlinkStoreState = Playback & StarlinkFields & StarlinkOwnActions;
export type StarlinkStore = ExplainerStore<StarlinkStoreState>;

export type Change = Partial<StarlinkStoreState>;

interface Range {
  readonly min: number;
  readonly max: number;
}

const START_PRESET = 'dish' as const satisfies PresetId;

function within(value: number, { min, max }: Range): number {
  return clamp(value, min, max);
}

function restAt(phase: number, { playing, pausedByPreset }: StarlinkStoreState): Change {
  return { phase, playing: false, pausedByPreset: playing || pausedByPreset };
}

function playFrom(phase: number, still: number, state: StarlinkStoreState): Change {
  if (prefersReducedMotion()) return restAt(still, state);
  return { phase, playing: true, pausedByPreset: false };
}

function chapterChange(change: Change, state: StarlinkStoreState): Change {
  return { ...change, race: null, trip: false, ...restAt(state.phase, state) };
}

function firstArrival(race: RaceId): number {
  const { spaceMs, glassMs, totalMs } = raceTimes(race);
  return (CYCLE * Math.min(spaceMs, glassMs)) / totalMs;
}

function raceChange(race: RaceId, state: StarlinkStoreState): Change {
  if (state.race === race) return { race: null, phase: TRIP_START };
  return { race, route: 'ocean', trip: false, ...playFrom(0, firstArrival(race), state) };
}

function stageChange(stage: StageId, state: StarlinkStoreState): Change {
  const { start, still } = STAGES[stage];
  return { race: null, trip: false, ...playFrom(start, still, state) };
}

function openingState(): Change {
  return { phase: 0, playing: false, pausedByPreset: !prefersReducedMotion() };
}

export function createStarlinkStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): StarlinkStore {
  const { view, speed, setup } = PRESETS[START_PRESET];
  const store = createExplainerStore<StarlinkFields & StarlinkOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => {
        const choose = (change: Change) => set(chapterChange(change, get()));
        return {
          ...setup,
          setRoute: (route) =>
            set({ route, race: null, trip: true, ...playFrom(0, TRIP_STILL, get()) }),
          setAim: (degrees) => choose({ aim: within(degrees, AIM_RANGE) }),
          setAntennas: (antennas) => choose({ antennas }),
          setHeight: (kilometres) => choose({ height: within(kilometres, HEIGHT_RANGE) }),
          setSky: (seconds) => choose({ sky: within(seconds, SKY_RANGE) }),
          setNet: (net) => choose({ net }),
          setLatitude: (degrees) => choose({ latitude: within(degrees, LATITUDE_RANGE) }),
          setRace: (race) => set(raceChange(race, get())),
          showStage: (stage) => set(stageChange(stage, get())),
        };
      },
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { ...openingState(), ...overrides },
  );
  return followPlaybackRules(store);
}
