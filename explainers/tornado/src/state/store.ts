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
import { REST_UNITS, unitOf } from '../model/clock';
import { GUST_RANGE, QUIET_GUST_KMH, WRECKED_GUST_KMH } from '../model/damage';
import { DAY_SPREAD_C, SPREAD_RANGE } from '../model/funnel';
import { RADAR_RANGE } from '../model/radar';
import { DAY_SWIRL, RING_RANGE, SWIRL_RANGE, ringOfSlider } from '../model/vortex';
import { SHEAR_RANGE } from '../model/wind';
import { BASE_TIMELINE } from '../timeline';
import { followPlaybackRules } from './playbackRules';
import { PRESETS } from './presets';
import type { ChapterSetup, Preset } from './presets';

export type AirClock = 'moving' | 'halted' | 'stopped';

export interface TornadoFields extends ChapterSetup {
  readonly view: ViewOptions;
  readonly preset: PresetId;
  readonly rides: number;
  readonly airClock: AirClock;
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

function heldAt(phase: number): Change {
  return { held: true, phase, playing: false, gusting: false };
}

function swirlChange(value: number): Change {
  return { swirl: within(value, SWIRL_RANGE), record: 'goshen', stand: 'outside' };
}

function rideChange({ view, rides }: TornadoStoreState): Change {
  const { setup } = PRESETS.storm;
  return { ...setup, view: { ...view, clouds: true }, rides: rides + 1, airClock: 'moving' };
}

function gustChange(): Change {
  return prefersReducedMotion()
    ? { gustKmh: WRECKED_GUST_KMH }
    : { gustKmh: QUIET_GUST_KMH, gusting: true, airClock: 'moving' };
}

export function createTornadoStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): TornadoStore {
  const { view, speed, setup, pauseAt } = PRESETS[START_PRESET];
  const store = createExplainerStore<TornadoFields & TornadoOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => {
        const enter = (id: PresetId) => {
          if (get().preset !== id) get().applyPreset(id);
        };
        const show = (id: PresetId, change: Change) => {
          enter(id);
          set({ ...heldAt(REST_UNITS[id]), ...change });
        };
        const watchTheEnd = () => {
          show('end', prefersReducedMotion() ? { phase: unitOf('rope') } : {});
          if (!prefersReducedMotion()) get().play();
        };
        return {
          ...setup,
          rides: 0,
          airClock: 'moving',
          setShear: (ms) => show('storm', { shearMs: within(ms, SHEAR_RANGE) }),
          setRing: (slider) => show('spin', { ringM: ringOfSlider(within(slider, RING_RANGE)) }),
          setSpread: (degrees) => show('funnel', { spreadC: within(degrees, SPREAD_RANGE) }),
          setSwirl: (value) => show('inside', swirlChange(value)),
          setStand: (stand) => {
            enter('inside');
            const radar = stand !== 'inside' && get().view.radar;
            show('inside', { stand, record: 'goshen', view: { ...get().view, radar } });
          },
          setRecord: (record) => show('inside', { record, stand: 'compare', swirl: DAY_SWIRL }),
          setGust: (kmh) => show('house', { gustKmh: within(kmh, GUST_RANGE) }),
          setRadarKm: (km) => show('radar', { radarKm: within(km, RADAR_RANGE) }),
          setSignal: (signal) => show('radar', { signal }),
          showMoment: (moment) => show('funnel', { phase: unitOf(moment), spreadC: DAY_SPREAD_C }),
          showWatch: (watch) => {
            if (watch === 'end') return watchTheEnd();
            if (watch === 'house') return show('house', gustChange());
            enter('storm');
            show('storm', rideChange(get()));
          },
        };
      },
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { phase: pauseAt, playing: false, ...overrides },
  );
  return followPlaybackRules(store);
}
