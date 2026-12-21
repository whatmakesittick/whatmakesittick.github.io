import type { ExplainerStore, Playback, PlaybackState } from '@core/explainer';
import { clamp, toRadians } from '@core/math';
import { createExplainerStore } from '@core/store';
import type { ActuatorFocus, FitId, GaitId, GripId, PhaseId, PresetId, ViewOptions } from '../ids';
import { phaseAt } from '../model/phases';
import { SPEED_RANGE } from '../model/playback';
import { HUMANOID_ROBOT_TIMELINE } from '../timeline';
import { DEFAULT_VIEW, PRESETS, isChipPreset } from './presets';
import type { Preset } from './presets';

export interface ChapterControls {
  gait: GaitId;
  grip: GripId;
  kneeBend: number | null;
  focus: ActuatorFocus;
}

export interface HumanoidRobotFields extends ChapterControls {
  fit: FitId;
  reveal: boolean;
  view: ViewOptions;
  preset: PresetId;
}

export interface HumanoidRobotOwnActions {
  setFit(fit: FitId): void;
  setGait(gait: GaitId): void;
  setGrip(grip: GripId): void;
  setKneeBend(radians: number | null): void;
  setFocus(focus: ActuatorFocus): void;
}

export type HumanoidRobotState = PlaybackState & HumanoidRobotFields;
export type HumanoidRobotStoreState = Playback & HumanoidRobotFields & HumanoidRobotOwnActions;
export type HumanoidRobotStore = ExplainerStore<HumanoidRobotStoreState>;

export const KNEE_BEND_RANGE = { min: 0, max: 110, step: 1 } as const;

export const CHAPTER_CONTROL_DEFAULTS: Readonly<ChapterControls> = {
  gait: 'gen2',
  grip: 'right',
  kneeBend: null,
  focus: 'all',
};

const DEFAULT_FIT: FitId = 'clean';
const KNEE_BEND_PHASE: PhaseId = 'walk';

const START_PRESET: PresetId = 'body';
const START = PRESETS[START_PRESET];
const START_PHASE = START.startAt ?? 0;
const KNEE_BEND_START_S = PRESETS.knee.startAt ?? START_PHASE;

export function clampKneeBend(radians: number): number {
  return clamp(radians, toRadians(KNEE_BEND_RANGE.min), toRadians(KNEE_BEND_RANGE.max));
}

function presetFields(preset: Preset): Partial<HumanoidRobotFields> {
  const reveal = { reveal: preset.reveal };
  if (preset.keepsControls) return reveal;
  return { ...CHAPTER_CONTROL_DEFAULTS, ...reveal };
}

function inKneeBendPhase(phase: number): boolean {
  return phaseAt(phase) === KNEE_BEND_PHASE;
}

function kneeBendChange(radians: number | null, phase: number): Partial<HumanoidRobotStoreState> {
  if (radians === null) return { kneeBend: null };
  const bent = { kneeBend: clampKneeBend(radians), playing: false, pausedByPreset: false };
  return inKneeBendPhase(phase) ? bent : { ...bent, phase: KNEE_BEND_START_S };
}

function kneeBendEnds(state: HumanoidRobotStoreState, previous: HumanoidRobotStoreState): boolean {
  const started = state.playing && !previous.playing;
  return started || !inKneeBendPhase(state.phase);
}

function keepKneeBendInPausedWalk(store: HumanoidRobotStore): HumanoidRobotStore {
  store.subscribe((state, previous) => {
    if (state.kneeBend !== null && kneeBendEnds(state, previous)) {
      store.setState({ kneeBend: null });
    }
  });
  return store;
}

function hasEnded({ phase, playing }: HumanoidRobotStoreState): boolean {
  return !playing && phase >= HUMANOID_ROBOT_TIMELINE.cycle;
}

function playChapterAfterEnd(store: HumanoidRobotStore): HumanoidRobotStore {
  store.subscribe((state, previous) => {
    const chapterChanged = state.preset !== previous.preset && !isChipPreset(state.preset);
    if (chapterChanged && hasEnded(previous) && !state.playing) state.play();
  });
  return store;
}

function endRevealOnShellToggle(store: HumanoidRobotStore): HumanoidRobotStore {
  store.subscribe((state, previous) => {
    const toggled = state.view.shell !== previous.view.shell;
    if (toggled && state.reveal && previous.reveal) store.setState({ reveal: false });
  });
  return store;
}

export function createHumanoidRobotStore(
  overrides: Partial<HumanoidRobotStoreState> = {},
): HumanoidRobotStore {
  const store = createExplainerStore<HumanoidRobotFields & HumanoidRobotOwnActions, Preset>(
    {
      timeline: HUMANOID_ROBOT_TIMELINE,
      presets: PRESETS,
      defaults: {
        preset: START_PRESET,
        speed: START.speed ?? SPEED_RANGE.default,
        view: { ...DEFAULT_VIEW, ...START.view },
      },
      extend: (set, get) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        fit: DEFAULT_FIT,
        reveal: START.reveal,
        setFit: (fit) => set({ fit }),
        setGait: (gait) => set({ gait }),
        setGrip: (grip) => set({ grip }),
        setKneeBend: (radians) => set(kneeBendChange(radians, get().phase)),
        setFocus: (focus) => set({ focus }),
      }),
      presetState: presetFields,
    },
    { phase: START_PHASE, ...overrides },
  );
  return playChapterAfterEnd(endRevealOnShellToggle(keepKneeBendInPausedWalk(store)));
}
