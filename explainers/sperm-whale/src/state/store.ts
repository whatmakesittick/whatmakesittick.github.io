import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type { BodyId, NoseStepId, OxygenSubjectId, PresetId, ViewOptions } from '../ids';
import { depthMarkM, unitsAtDepth } from '../model/marks';
import type { DepthMarkId } from '../model/marks';
import { WHALE_TIMELINE } from '../timeline';
import { CHAPTER_CONTROL_DEFAULTS, ECHO_RANGE_M, PRESETS, PROBE_DEPTH_RANGE } from './presets';
import type { ChapterControls, Preset } from './presets';

export type ViewState = { [Key in keyof ViewOptions]: ViewOptions[Key] };

export interface WhaleFields extends ChapterControls {
  body: BodyId;
  view: ViewState;
  preset: PresetId;
}

export interface WhaleOwnActions {
  setBody(body: BodyId): void;
  setOxygenFor(subject: OxygenSubjectId): void;
  setProbeDepth(depthM: number | null): void;
  setNoseStep(step: NoseStepId | null): void;
  setEchoRange(rangeM: number): void;
  setDepthMark(mark: DepthMarkId): void;
}

export type WhaleState = PlaybackState & WhaleFields;
export type WhaleStoreState = Playback & WhaleFields & WhaleOwnActions;
export type WhaleStore = ExplainerStore<WhaleStoreState>;

export const DEFAULT_VIEW: ViewState = { labels: true, pulses: false, sound: false, music: true };

const MARK_RELEASE_UNITS = 3;

const START_PRESET: PresetId = 'breath';
const START = PRESETS[START_PRESET];
const START_VIEW: ViewState = { ...DEFAULT_VIEW, ...START.view };
export const START_PHASE = START.startAt ?? 0;

function snap(value: number, { min, max, step }: { min: number; max: number; step: number }) {
  return clamp(min + Math.round((value - min) / step) * step, min, max);
}

function presetFields(preset: Preset, state: WhaleFields): Partial<WhaleFields> {
  if (PRESETS[state.preset] === preset) return {};
  return { ...CHAPTER_CONTROL_DEFAULTS, ...preset.start, body: preset.body };
}

export function createWhaleStore(
  overrides: Partial<WhaleStoreState> = {},
  timeline: Timeline = WHALE_TIMELINE,
): WhaleStore {
  let markPhase = 0;
  const store = createExplainerStore<WhaleFields & WhaleOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed: START.speed ?? 1, view: START_VIEW },
      extend: (set, get) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        ...START.start,
        body: START.body,
        setBody: (body) => set({ body }),
        setOxygenFor: (oxygenFor) => set({ oxygenFor }),
        setProbeDepth: (depthM) =>
          set({ probeDepthM: depthM === null ? null : snap(depthM, PROBE_DEPTH_RANGE) }),
        setNoseStep: (noseStep) => set({ noseStep }),
        setEchoRange: (rangeM) =>
          set({ echoRangeM: clamp(Math.round(rangeM), ECHO_RANGE_M.min, ECHO_RANGE_M.max) }),
        setDepthMark: (depthMark) => {
          markPhase = unitsAtDepth(depthMarkM(depthMark));
          get().setPhase(markPhase);
          set({ depthMark });
        },
      }),
      presetState: presetFields,
    },
    { phase: START_PHASE, ...overrides },
  );
  store.subscribe(
    (state) => state.phase,
    (phase) => {
      if (store.getState().depthMark && Math.abs(phase - markPhase) > MARK_RELEASE_UNITS) {
        store.setState({ depthMark: null });
      }
    },
  );
  return store;
}
