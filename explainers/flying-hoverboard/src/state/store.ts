import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type { MotorsChoice, PresetId, RiderKg, ViewOptions } from '../ids';
import { BATTERY_RANGE_KG, DEFAULT_RIDER_KG } from '../model';
import { HOVERBOARD_TIMELINE } from '../timeline';
import { CHAPTER_CONTROL_DEFAULTS, DEFAULT_VIEW, PRESETS } from './presets';
import type { ChapterControls, Preset } from './presets';

export interface HoverboardFields extends ChapterControls {
  riderKg: RiderKg;
  view: ViewOptions;
  preset: PresetId;
}

export interface HoverboardOwnActions {
  setRiderKg(riderKg: RiderKg): void;
  setMotors(motors: MotorsChoice): void;
  setBatteryKg(batteryKg: number): void;
}

export type HoverboardState = PlaybackState & HoverboardFields;
export type HoverboardStoreState = Playback & HoverboardFields & HoverboardOwnActions;
export type HoverboardStore = ExplainerStore<HoverboardStoreState>;

const START_PRESET: PresetId = 'board';
const START = PRESETS[START_PRESET];

export function snapBatteryKg(batteryKg: number): number {
  const { min, max, step } = BATTERY_RANGE_KG;
  return clamp(min + Math.round((batteryKg - min) / step) * step, min, max);
}

function presetFields(preset: Preset, state: HoverboardFields): Partial<HoverboardFields> {
  if (PRESETS[state.preset] === preset) return {};
  return { ...CHAPTER_CONTROL_DEFAULTS, motors: preset.motors };
}

function isOpening({ playing, phase, preset }: HoverboardStoreState): boolean {
  return playing && phase === PRESETS[preset].startAt;
}

function restOnStill(state: HoverboardStoreState): void {
  const { stillAt } = PRESETS[state.preset];
  if (!state.playing && state.phase !== stillAt) state.setPhase(stillAt);
}

function followChapters(store: HoverboardStore): HoverboardStore {
  const { tick, applyPreset, pause } = store.getState();
  const current = () => store.getState();
  store.setState({
    tick: (deltaSeconds) => {
      const wasPlaying = current().playing;
      tick(deltaSeconds);
      if (wasPlaying && !current().playing) store.setState({ pausedByPreset: true });
    },
    applyPreset: (id) => {
      applyPreset(id);
      restOnStill(current());
    },
    pause: () => {
      const opening = isOpening(current());
      pause();
      if (opening) restOnStill(current());
    },
  });
  return store;
}

export function createHoverboardStore(
  overrides: Partial<HoverboardStoreState> = {},
  timeline: Timeline = HOVERBOARD_TIMELINE,
): HoverboardStore {
  const store = createExplainerStore<HoverboardFields & HoverboardOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed: START.speed ?? 1, view: { ...DEFAULT_VIEW } },
      extend: (set) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        motors: START.motors,
        riderKg: DEFAULT_RIDER_KG,
        setRiderKg: (riderKg) => set({ riderKg }),
        setMotors: (motors) => set({ motors }),
        setBatteryKg: (batteryKg) => set({ batteryKg: snapBatteryKg(batteryKg) }),
      }),
      presetState: presetFields,
    },
    { phase: START.startAt ?? 0, ...overrides },
  );
  return followChapters(store);
}
