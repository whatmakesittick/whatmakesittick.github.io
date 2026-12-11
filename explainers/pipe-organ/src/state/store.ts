import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type { PresetId, StopId, ViewOptions } from '../ids';
import { MOMENTS } from '../model/note';
import { NOTE_RANGE } from '../model/scale';
import { orderedStops, toggledStops } from '../model/stops';
import { WIND_RANGE } from '../model/wind';
import { PIPE_ORGAN_TIMELINE } from '../timeline';
import { CHAPTER_CONTROL_DEFAULTS, DEFAULT_VIEW, PRESETS } from './presets';
import type { ChapterControls, Preset } from './presets';

export const DEFAULT_NOTE = 48;

export interface LetGo {
  resumes: boolean;
}

export interface PipeOrganFields extends ChapterControls {
  letGo: LetGo | null;
  note: number;
  view: ViewOptions;
  preset: PresetId;
}

export interface PipeOrganOwnActions {
  setNote(note: number): void;
  setStops(stops: readonly StopId[]): void;
  toggleStop(stop: StopId): void;
  setBlower(on: boolean): void;
  setWindMm(windMm: number): void;
  holdKey(): void;
  releaseKey(): void;
}

export type PipeOrganState = PlaybackState & PipeOrganFields;
export type PipeOrganStoreState = Playback & PipeOrganFields & PipeOrganOwnActions;
export type PipeOrganStore = ExplainerStore<PipeOrganStoreState>;

const START_PRESET: PresetId = 'instrument';
const START = PRESETS[START_PRESET];

function snapWind(windMm: number): number {
  const { min, max, step } = WIND_RANGE;
  return clamp(min + Math.round((windMm - min) / step) * step, min, max);
}

function pauseResumes({ playing, pausedByPreset }: PlaybackState): boolean {
  return playing || pausedByPreset;
}

function presetFields(preset: Preset, state: PipeOrganFields): Partial<PipeOrganFields> {
  if (PRESETS[state.preset] === preset) return {};
  return { ...CHAPTER_CONTROL_DEFAULTS, ...preset.start };
}

function isReleasing(phase: number): boolean {
  return phase >= MOMENTS.keyUp && phase < MOMENTS.silent;
}

function afterRelease(from: number, to: number, { resumes }: LetGo): Partial<PipeOrganStoreState> {
  if (!isReleasing(from)) return { letGo: null };
  if (to >= from && to < MOMENTS.silent) return {};
  return { phase: MOMENTS.silent, playing: false, pausedByPreset: resumes, letGo: null };
}

function stopAfterRelease(store: PipeOrganStore): PipeOrganStore {
  const { tick: advance } = store.getState();
  store.setState({
    tick: (deltaSeconds) => {
      const before = store.getState();
      advance(deltaSeconds);
      if (!before.playing || !before.letGo) return;
      store.setState(afterRelease(before.phase, store.getState().phase, before.letGo));
    },
  });
  return store;
}

export function createPipeOrganStore(
  overrides: Partial<PipeOrganStoreState> = {},
  timeline: Timeline = PIPE_ORGAN_TIMELINE,
): PipeOrganStore {
  const store = createExplainerStore<PipeOrganFields & PipeOrganOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed: START.speed ?? 1, view: { ...DEFAULT_VIEW } },
      extend: (set, get) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        ...START.start,
        note: DEFAULT_NOTE,
        letGo: null,
        setNote: (note) => set({ note: clamp(Math.round(note), NOTE_RANGE.min, NOTE_RANGE.max) }),
        setStops: (stops) => set({ stops: orderedStops(stops) }),
        toggleStop: (stop) => set((state) => ({ stops: toggledStops(state.stops, stop) })),
        setBlower: (blower) => set({ blower }),
        setWindMm: (windMm) => set({ windMm: snapWind(windMm) }),
        holdKey: () =>
          set({
            phase: MOMENTS.held,
            playing: false,
            pausedByPreset: pauseResumes(get()),
            letGo: null,
          }),
        releaseKey: () =>
          set({
            phase: MOMENTS.keyUp,
            playing: true,
            pausedByPreset: false,
            letGo: { resumes: pauseResumes(get()) },
          }),
      }),
      presetState: presetFields,
    },
    { phase: START.startAt ?? 0, ...overrides },
  );
  return stopAfterRelease(store);
}
