import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type {
  EndingId,
  FramingId,
  MachineId,
  MomentId,
  PresetId,
  ShotChoices,
  ViewOptions,
} from '../ids';
import { MOMENTS, REPLAY_END_FROM, phaseAt } from '../model/phases';
import { TEMPERATURE_SLIDER } from '../model/fusionPower';
import { isDisruptionMoment } from '../model/playback';
import { TWIST_SLIDER } from '../model/twist';
import { BASE_TIMELINE, DEFAULT_ENDING } from '../timeline';
import { FRAMING_PRESETS, PRESETS, isChipPreset } from './presets';
import type { Preset } from './presets';

export interface FusionFields extends ShotChoices {
  temperature: number | null;
  machine: MachineId;
  openingRun: number;
  view: ViewOptions;
  preset: PresetId;
}

export interface FusionOwnActions {
  setTwist(twist: number | null): void;
  setTemperature(temperature: number): void;
  setEnding(ending: EndingId): void;
  showMoment(moment: MomentId): void;
  showFraming(framing: FramingId): void;
}

export type FusionState = PlaybackState & FusionFields;
export type FusionStoreState = Playback & FusionFields & FusionOwnActions;
export type FusionStore = ExplainerStore<FusionStoreState>;

const START_PRESET = 'trap' as const satisfies PresetId;
const START = PRESETS[START_PRESET];
const OPENING_PRESET = START;
const PLAYING_MOMENTS: readonly MomentId[] = ['firstLight', 'slipStarts'];

function presetFields(preset: Preset, { openingRun }: FusionStoreState): Partial<FusionFields> {
  return {
    machine: preset.machine,
    openingRun: preset === OPENING_PRESET ? openingRun + 1 : openingRun,
    ...preset.setup,
  };
}

function endingChange(ending: EndingId, state: FusionStoreState): Partial<FusionStoreState> {
  if (state.ending === ending) return {};
  if (phaseAt(state.phase) !== 'end') return { ending };
  return { ending, phase: REPLAY_END_FROM, playing: true, pausedByPreset: false };
}

function momentChange(moment: MomentId): Partial<FusionStoreState> {
  const playing = PLAYING_MOMENTS.includes(moment);
  const ending: Partial<FusionStoreState> = isDisruptionMoment(moment)
    ? { ending: 'disruption' }
    : {};
  return {
    ...ending,
    temperature: null,
    phase: MOMENTS[moment],
    playing,
    pausedByPreset: !playing,
  };
}

function temperatureChange(
  temperature: number,
  { playing, pausedByPreset }: FusionStoreState,
): Partial<FusionStoreState> {
  return {
    temperature: clamp(temperature, TEMPERATURE_SLIDER.min, TEMPERATURE_SLIDER.max),
    twist: null,
    phase: MOMENTS.fullPower,
    playing: false,
    pausedByPreset: playing || pausedByPreset,
  };
}

function handTemperatureBack(store: FusionStore): FusionStore {
  const { setPhase, step, jumpToPhase, play, togglePlaying } = store.getState();
  const afterRelease =
    <Arguments extends unknown[]>(action: (...values: Arguments) => void) =>
    (...values: Arguments) => {
      if (store.getState().temperature !== null) store.setState({ temperature: null });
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

function playChapterAfterEnd(store: FusionStore, cycle: number): FusionStore {
  store.subscribe((state, previous) => {
    const chapterChanged = state.preset !== previous.preset && !isChipPreset(state.preset);
    const ended = !previous.playing && previous.phase >= cycle;
    if (chapterChanged && ended && !state.playing) state.play();
  });
  return store;
}

export function createFusionStore(
  overrides: Partial<FusionStoreState> = {},
  timeline: Timeline = BASE_TIMELINE,
): FusionStore {
  const store = createExplainerStore<FusionFields & FusionOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: {
        preset: START_PRESET,
        speed: START.speed ?? 1,
        view: { ...START.view, labels: true },
      },
      extend: (set, get) => ({
        twist: null,
        temperature: null,
        ending: DEFAULT_ENDING,
        machine: START.machine,
        openingRun: 0,
        setTwist: (twist) =>
          set({
            twist: twist === null ? null : clamp(twist, TWIST_SLIDER.min, TWIST_SLIDER.max),
            temperature: null,
          }),
        setTemperature: (temperature) => set(temperatureChange(temperature, get())),
        setEnding: (ending) => set(endingChange(ending, get())),
        showMoment: (moment) => set(momentChange(moment)),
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
  return playChapterAfterEnd(handTemperatureBack(store), timeline.cycle);
}
