import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { prefersReducedMotion } from '@core/reducedMotion';
import { createExplainerStore } from '@core/store';
import type { NumericRange } from '@core/ui/range';
import type {
  CHOSEN_STAND_IDS,
  PresetId,
  RecordId,
  ShownMomentId,
  SignalId,
  ViewOptions,
  WatchId,
} from '../ids';
import { END_FROM, REST_UNITS, unitOf } from '../model/clock';
import { GUST_RANGE } from '../model/damage';
import { DAY_SPREAD_C, SPREAD_RANGE } from '../model/funnel';
import { RADAR_RANGE } from '../model/radar';
import { DAY_SWIRL, RING_RANGE, SWIRL_RANGE, ringOfSlider } from '../model/vortex';
import { SHEAR_RANGE } from '../model/wind';
import { BASE_TIMELINE } from '../timeline';
import { followPlaybackRules } from './playbackRules';
import { PRESETS } from './presets';
import type { ChapterSetup, Preset } from './presets';

export interface TornadoFields extends ChapterSetup {
  readonly view: ViewOptions;
  readonly preset: PresetId;
  readonly rides: number;
}

export interface TornadoOwnActions {
  setShear(metresPerSecond: number): void;
  setRing(slider: number): void;
  setSpread(degrees: number): void;
  setSwirl(value: number): void;
  setStand(stand: (typeof CHOSEN_STAND_IDS)[number]): void;
  setRecord(record: RecordId): void;
  setGust(kilometresPerHour: number): void;
  setRadarKm(kilometres: number): void;
  setSignal(signal: SignalId): void;
  showMoment(moment: ShownMomentId): void;
  showWatch(watch: WatchId): void;
}

export type TornadoState = PlaybackState & TornadoFields;
export type TornadoStoreState = Playback & TornadoFields & TornadoOwnActions;
export type TornadoStore = ExplainerStore<TornadoStoreState>;
export type Change = Partial<TornadoStoreState>;

const START_PRESET = 'storm' as const satisfies PresetId;

function within(value: number, { min, max }: NumericRange): number {
  return clamp(value, min, max);
}

function heldAt(phase: number, { playing, pausedByPreset }: TornadoStoreState): Change {
  return { held: true, phase, playing: playing || pausedByPreset, pausedByPreset: false };
}

function atRest(state: TornadoStoreState): Change {
  return heldAt(REST_UNITS[state.preset], state);
}

function swirlChange(value: number, state: TornadoStoreState): Change {
  return {
    ...atRest(state),
    swirl: within(value, SWIRL_RANGE),
    record: 'goshen',
    stand: state.stand === 'compare' ? 'outside' : state.stand,
  };
}

function rideChange(state: TornadoStoreState): Change {
  const { setup, startAt } = PRESETS[START_PRESET];
  const picture: Change = { ...setup, view: { ...state.view, clouds: true }, phase: startAt };
  if (prefersReducedMotion()) return picture;
  return { ...picture, rides: state.rides + 1, playing: true, pausedByPreset: false };
}

function endChange(): Change {
  const released = { held: false, pausedByPreset: false };
  if (prefersReducedMotion()) return { ...released, phase: unitOf('rope'), playing: false };
  return { ...released, phase: END_FROM, playing: true };
}

export function createTornadoStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): TornadoStore {
  const { view, speed, setup, startAt } = PRESETS[START_PRESET];
  const store = createExplainerStore<TornadoFields & TornadoOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => ({
        ...setup,
        rides: 0,
        setShear: (ms) => set({ ...atRest(get()), shearMs: within(ms, SHEAR_RANGE) }),
        setRing: (slider) =>
          set({ ...atRest(get()), ringM: ringOfSlider(within(slider, RING_RANGE)) }),
        setSpread: (degrees) => set({ ...atRest(get()), spreadC: within(degrees, SPREAD_RANGE) }),
        setSwirl: (value) => set(swirlChange(value, get())),
        setStand: (stand) => set({ ...atRest(get()), stand, record: 'goshen' }),
        setRecord: (record) =>
          set({ ...atRest(get()), record, stand: 'compare', swirl: DAY_SWIRL }),
        setGust: (kmh) => set({ ...atRest(get()), gustKmh: within(kmh, GUST_RANGE) }),
        setRadarKm: (km) => set({ ...atRest(get()), radarKm: within(km, RADAR_RANGE) }),
        setSignal: (signal) => set({ ...atRest(get()), signal }),
        showMoment: (moment) => set({ ...heldAt(unitOf(moment), get()), spreadC: DAY_SPREAD_C }),
        showWatch: (watch) => set(watch === 'ride' ? rideChange(get()) : endChange()),
      }),
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { phase: startAt, playing: !prefersReducedMotion(), ...overrides },
  );
  return followPlaybackRules(store);
}
