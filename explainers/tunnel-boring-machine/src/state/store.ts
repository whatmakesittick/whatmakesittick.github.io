import type { ExplainerStore, Playback, PlaybackState } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import { PRESET_IDS } from '../ids';
import type { PresetId, SoilId, ViewOptions } from '../ids';
import { SPEED_RANGE, SUPPORT_SHARE_RANGE, WORKING_SHARE } from '../model';
import { TUNNEL_TIMELINE } from '../timeline';
import { DEFAULT_VIEW, PRESETS, chapterOf } from './presets';
import type { Preset } from './presets';

export interface ChapterControls {
  supportShare: number;
}

export interface TunnelFields extends ChapterControls {
  view: ViewOptions;
  preset: PresetId;
  soil: SoilId;
}

export interface TunnelOwnActions {
  setSoil(soil: SoilId): void;
  setSupportShare(share: number): void;
}

export type TunnelState = PlaybackState & TunnelFields;
export type TunnelStoreState = Playback & TunnelFields & TunnelOwnActions;
export type TunnelStore = ExplainerStore<TunnelStoreState>;

export const CHAPTER_CONTROL_DEFAULTS: Readonly<ChapterControls> = {
  supportShare: WORKING_SHARE,
};

const DEFAULT_SOIL: SoilId = 'sand';
const START_PRESET: PresetId = 'cutterhead';
const START = PRESETS[START_PRESET];
const START_PHASE = START.startAt ?? 0;
const SHARE_STEPS_PER_UNIT = Math.round(1 / SUPPORT_SHARE_RANGE.step);

export function snapSupportShare(share: number): number {
  const snapped = Math.round(share * SHARE_STEPS_PER_UNIT) / SHARE_STEPS_PER_UNIT;
  return clamp(snapped, SUPPORT_SHARE_RANGE.min, SUPPORT_SHARE_RANGE.max);
}

function presetIdOf(preset: Preset): PresetId | undefined {
  return PRESET_IDS.find((id) => PRESETS[id] === preset);
}

function presetFields(preset: Preset, state: TunnelFields): Partial<TunnelFields> {
  const next = presetIdOf(preset);
  if (next && chapterOf(next) === chapterOf(state.preset)) return {};
  return { ...CHAPTER_CONTROL_DEFAULTS };
}

export function createTunnelStore(overrides: Partial<TunnelStoreState> = {}): TunnelStore {
  return createExplainerStore<TunnelFields & TunnelOwnActions, Preset>(
    {
      timeline: TUNNEL_TIMELINE,
      presets: PRESETS,
      defaults: {
        preset: START_PRESET,
        speed: START.speed ?? SPEED_RANGE.default,
        view: { ...DEFAULT_VIEW },
      },
      extend: (set) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        soil: DEFAULT_SOIL,
        setSoil: (soil) => set({ soil }),
        setSupportShare: (share) => set({ supportShare: snapSupportShare(share) }),
      }),
      presetState: presetFields,
    },
    { phase: START_PHASE, ...overrides },
  );
}
