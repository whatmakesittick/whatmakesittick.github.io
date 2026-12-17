import type { ExplainerStore, Playback, PlaybackState } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import { PRESET_IDS } from '../ids';
import type { PresetId, PropellerSetId, ViewOptions } from '../ids';
import { EARLY_TILT_MAX_DEG, EARLY_TILT_STEP_DEG, SPEED_RANGE } from '../model';
import { AIR_TAXI_TIMELINE } from '../timeline';
import { DEFAULT_VIEW, PRESETS, isChipPreset } from './presets';
import type { Preset } from './presets';

export interface ChapterControls {
  propellers: PropellerSetId;
  earlyTilt: number;
}

export interface AirTaxiFields extends ChapterControls {
  view: ViewOptions;
  preset: PresetId;
}

export interface AirTaxiOwnActions {
  setPropellers(propellers: PropellerSetId): void;
  setEarlyTilt(degrees: number): void;
}

export type AirTaxiState = PlaybackState & AirTaxiFields;
export type AirTaxiStoreState = Playback & AirTaxiFields & AirTaxiOwnActions;
export type AirTaxiStore = ExplainerStore<AirTaxiStoreState>;

export const EARLY_TILT_RANGE = {
  min: 0,
  max: EARLY_TILT_MAX_DEG,
  step: EARLY_TILT_STEP_DEG,
} as const;

export const CHAPTER_CONTROL_DEFAULTS: Readonly<ChapterControls> = {
  propellers: 'allSix',
  earlyTilt: 0,
};

const FAILURE_CONTROLS: Readonly<ChapterControls> = {
  propellers: 'twoStopped',
  earlyTilt: 0,
};

const START_PRESET: PresetId = 'hover';
const START = PRESETS[START_PRESET];
const START_PHASE = START.startAt ?? 0;

export function snapEarlyTilt(degrees: number): number {
  const { min, max, step } = EARLY_TILT_RANGE;
  return clamp(min + Math.round((degrees - min) / step) * step, min, max);
}

function presetIdOf(preset: Preset): PresetId | undefined {
  return PRESET_IDS.find((id) => PRESETS[id] === preset);
}

function presetFields(preset: Preset): Partial<ChapterControls> {
  const id = presetIdOf(preset);
  if (!id || isChipPreset(id)) return {};
  return id === 'failure' ? { ...FAILURE_CONTROLS } : { ...CHAPTER_CONTROL_DEFAULTS };
}

export function createAirTaxiStore(overrides: Partial<AirTaxiStoreState> = {}): AirTaxiStore {
  return createExplainerStore<AirTaxiFields & AirTaxiOwnActions, Preset>(
    {
      timeline: AIR_TAXI_TIMELINE,
      presets: PRESETS,
      defaults: {
        preset: START_PRESET,
        speed: START.speed ?? SPEED_RANGE.default,
        view: { ...DEFAULT_VIEW },
      },
      extend: (set) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        setPropellers: (propellers) => set({ propellers }),
        setEarlyTilt: (degrees) => set({ earlyTilt: snapEarlyTilt(degrees) }),
      }),
      presetState: presetFields,
    },
    { phase: START_PHASE, ...overrides },
  );
}
