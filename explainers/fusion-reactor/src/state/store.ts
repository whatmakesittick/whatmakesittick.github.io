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
import { isDisruptionMoment } from '../model/playback';
import { TWIST_SLIDER } from '../model/twist';
import { BASE_TIMELINE, DEFAULT_ENDING } from '../timeline';
import { FRAMING_PRESETS, PRESETS, isChipPreset } from './presets';
import type { Preset } from './presets';

export interface FusionFields extends ShotChoices {
  machine: MachineId;
  openingRun: number;
  view: ViewOptions;
  preset: PresetId;
}

export interface FusionOwnActions {
  setTwist(twist: number | null): void;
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
  return { ...ending, phase: MOMENTS[moment], playing, pausedByPreset: !playing };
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
        ending: DEFAULT_ENDING,
        machine: START.machine,
        openingRun: 0,
        setTwist: (twist) =>
          set({ twist: twist === null ? null : clamp(twist, TWIST_SLIDER.min, TWIST_SLIDER.max) }),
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
  return playChapterAfterEnd(store, timeline.cycle);
}
