import type { ExplainerStore, Playback, PlaybackState } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import { PRESET_IDS } from '../ids';
import type { BurnEnginesId, PresetId, ViewOptions } from '../ids';
import { LANDING_MASS_T, SPEED_RANGE } from '../model';
import { STARSHIP_CATCH_TIMELINE } from '../timeline';
import { DEFAULT_VIEW, PRESETS, chapterOf } from './presets';
import type { Preset } from './presets';

export interface ChapterControls {
  burnEngines: BurnEnginesId;
  catchMassT: number;
}

export interface StarshipCatchFields extends ChapterControls {
  view: ViewOptions;
  preset: PresetId;
}

export interface StarshipCatchOwnActions {
  setBurnEngines(engines: BurnEnginesId): void;
  setCatchMassT(tonnes: number): void;
}

export type StarshipCatchState = PlaybackState & StarshipCatchFields;
export type StarshipCatchStoreState = Playback & StarshipCatchFields & StarshipCatchOwnActions;
export type StarshipCatchStore = ExplainerStore<StarshipCatchStoreState>;

export const CATCH_MASS_RANGE = {
  min: LANDING_MASS_T.low,
  max: LANDING_MASS_T.high,
  step: 2,
} as const;

export const CHAPTER_CONTROL_DEFAULTS: Readonly<ChapterControls> = {
  burnEngines: '13',
  catchMassT: LANDING_MASS_T.mid,
};

export const START_PRESET: PresetId = 'why';
const START = PRESETS[START_PRESET];
export const START_PHASE = START.startAt ?? 0;

export function snapCatchMass(tonnes: number): number {
  const { min, max, step } = CATCH_MASS_RANGE;
  return clamp(min + Math.round((tonnes - min) / step) * step, min, max);
}

function presetIdOf(preset: Preset): PresetId | undefined {
  return PRESET_IDS.find((id) => PRESETS[id] === preset);
}

function presetFields(preset: Preset, state: StarshipCatchFields): Partial<StarshipCatchFields> {
  const next = presetIdOf(preset);
  if (next && chapterOf(next) === chapterOf(state.preset)) return {};
  return { ...CHAPTER_CONTROL_DEFAULTS };
}

export function createStarshipCatchStore(
  overrides: Partial<StarshipCatchStoreState> = {},
): StarshipCatchStore {
  return createExplainerStore<StarshipCatchFields & StarshipCatchOwnActions, Preset>(
    {
      timeline: STARSHIP_CATCH_TIMELINE,
      presets: PRESETS,
      defaults: {
        preset: START_PRESET,
        speed: START.speed ?? SPEED_RANGE.default,
        view: { ...DEFAULT_VIEW },
      },
      extend: (set) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        setBurnEngines: (burnEngines) => set({ burnEngines }),
        setCatchMassT: (tonnes) => set({ catchMassT: snapCatchMass(tonnes) }),
      }),
      presetState: presetFields,
    },
    { phase: START_PHASE, ...overrides },
  );
}
