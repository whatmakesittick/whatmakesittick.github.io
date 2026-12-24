import type { ExplainerStore, Playback, PlaybackState } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type {
  FramingId,
  LookId,
  LoopOptionId,
  MomentId,
  PresetId,
  RunChoices,
  ViewOptions,
} from '../ids';
import { TEMPERATURE_RANGE } from '../model/heat';
import {
  CYCLE_UNITS,
  MOMENT_SPANS,
  PUMP_STOPS,
  isLoopStopped,
  sameLightRunning,
} from '../model/phases';
import { STATION_TIMELINE } from '../timeline';
import { FRAMING_PRESETS, PRESETS, isChipPreset } from './presets';
import type { Preset } from './presets';

export interface StationFields extends RunChoices {
  look: LookId;
  view: ViewOptions;
  preset: PresetId;
}

export interface StationOwnActions {
  setLoopB(option: LoopOptionId): void;
  setLook(look: LookId): void;
  setRadiatorTemperature(celsius: number): void;
  showMoment(moment: MomentId): void;
  showFraming(framing: FramingId): void;
}

export type StationState = PlaybackState & StationFields;
export type StationStoreState = Playback & StationFields & StationOwnActions;
export type StationStore = ExplainerStore<StationStoreState>;

type Change = Partial<StationStoreState>;

const START_PRESET = 'flask' as const satisfies PresetId;
const START = PRESETS[START_PRESET];
const STILL_AFTER_STOP = 4;

function presetFields(preset: Preset, { look }: StationStoreState): Partial<StationFields> {
  return { look: preset.look ?? look, ...preset.setup };
}

export function loopOf({ phase }: Pick<StationState, 'phase'>): LoopOptionId {
  return isLoopStopped(phase) ? 'stopped' : 'running';
}

function loopChange(option: LoopOptionId, state: StationStoreState): Change {
  if (loopOf(state) === option) return {};
  if (option === 'running') {
    return { phase: sameLightRunning(state.phase), radiatorTemperature: null };
  }
  return {
    phase: state.playing ? PUMP_STOPS : PUMP_STOPS + STILL_AFTER_STOP,
    radiatorTemperature: null,
  };
}

function temperatureChange(
  celsius: number,
  { phase, playing, pausedByPreset }: StationStoreState,
): Change {
  return {
    radiatorTemperature: clamp(celsius, TEMPERATURE_RANGE.min, TEMPERATURE_RANGE.max),
    look: 'infrared',
    phase: isLoopStopped(phase) ? sameLightRunning(phase) : phase,
    playing: false,
    pausedByPreset: playing || pausedByPreset,
  };
}

function momentChange(moment: MomentId, state: StationStoreState): Change {
  const { start, look = state.look } = MOMENT_SPANS[moment];
  return { phase: start, look, radiatorTemperature: null, playing: true, pausedByPreset: false };
}

function handTemperatureBack(store: StationStore): StationStore {
  const { setPhase, step, jumpToPhase, play, togglePlaying } = store.getState();
  const afterRelease =
    <Arguments extends unknown[]>(action: (...values: Arguments) => void) =>
    (...values: Arguments) => {
      if (store.getState().radiatorTemperature !== null)
        store.setState({ radiatorTemperature: null });
      action(...values);
    };
  store.setState({
    setPhase: afterRelease(setPhase),
    step: afterRelease(step),
    jumpToPhase: afterRelease(jumpToPhase),
    play: afterRelease(play),
    togglePlaying: afterRelease(togglePlaying),
  });
  return store;
}

function playChapterAfterEnd(store: StationStore): StationStore {
  store.subscribe((state, previous) => {
    const chapterChanged = state.preset !== previous.preset && !isChipPreset(state.preset);
    const ended = !previous.playing && previous.phase >= CYCLE_UNITS;
    if (chapterChanged && ended && !state.playing) state.play();
  });
  return store;
}

export function createStationStore(overrides: Partial<StationStoreState> = {}): StationStore {
  const store = createExplainerStore<StationFields & StationOwnActions, Preset>(
    {
      timeline: STATION_TIMELINE,
      presets: PRESETS,
      defaults: {
        preset: START_PRESET,
        speed: START.speed ?? 1,
        view: { ...START.view, labels: true },
      },
      extend: (set, get) => ({
        look: 'normal',
        radiatorTemperature: null,
        turning: 'story',
        setLoopB: (option) => set(loopChange(option, get())),
        setLook: (look) => set({ look }),
        setRadiatorTemperature: (celsius) => set(temperatureChange(celsius, get())),
        showMoment: (moment) => set(momentChange(moment, get())),
        showFraming: (framing) => {
          const { playing, pausedByPreset, applyPreset } = get();
          applyPreset(FRAMING_PRESETS[framing]);
          set({ playing, pausedByPreset });
        },
      }),
      presetState: presetFields,
    },
    overrides,
  );
  return playChapterAfterEnd(handTemperatureBack(store));
}
