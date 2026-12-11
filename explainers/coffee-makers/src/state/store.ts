import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import { MACHINE_IDS } from '../ids';
import type { CameraView, MachineId, PathStepId, PresetId, ViewOptions } from '../ids';
import { COFFEE_TIMELINE_BASE } from '../timeline';
import {
  BOILER_TEMP_RANGE,
  CHAPTER_CONTROL_DEFAULTS,
  DEFAULT_VIEW,
  GRIND_RANGE,
  HEATER_POWER_RANGE,
  PRESETS,
} from './presets';
import type { ChapterControls, Preset } from './presets';

export interface CoffeeFields extends ChapterControls {
  machine: MachineId;
  view: ViewOptions;
  preset: PresetId;
}

export interface CoffeeOwnActions {
  setMachine(machine: MachineId): void;
  setBoilerTemp(tempC: number): void;
  setHeaterPower(heaterW: number): void;
  setPathStep(step: PathStepId | null): void;
  setGrind(grindUm: number): void;
}

export type CoffeeState = PlaybackState & CoffeeFields;
export type CoffeeStoreState = Playback & CoffeeFields & CoffeeOwnActions;
export type CoffeeStore = ExplainerStore<CoffeeStoreState>;

const START_PRESET: PresetId = 'job';
const START = PRESETS[START_PRESET];
export const START_PHASE = START.startAt ?? 0;

const ESPRESSO: MachineId = 'espresso';
const MACHINE_VIEWS: ReadonlySet<CameraView> = new Set<CameraView>(['machine', 'bed']);

function snap(value: number, { min, max, step }: { min: number; max: number; step: number }) {
  return clamp(min + Math.round((value - min) / step) * step, min, max);
}

function presetFields(preset: Preset, state: CoffeeFields): Partial<CoffeeFields> {
  if (PRESETS[state.preset] === preset) return {};
  return { ...CHAPTER_CONTROL_DEFAULTS, ...preset.start, machine: preset.machine };
}

export function createCoffeeStore(
  overrides: Partial<CoffeeStoreState> = {},
  timeline: Timeline = COFFEE_TIMELINE_BASE,
): CoffeeStore {
  return createExplainerStore<CoffeeFields & CoffeeOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed: START.speed ?? 1, view: { ...DEFAULT_VIEW } },
      extend: (set, get) => ({
        ...CHAPTER_CONTROL_DEFAULTS,
        ...START.start,
        machine: START.machine,
        setMachine: (machine) => {
          if (!MACHINE_IDS.includes(machine) || machine === get().machine) return;
          set(machine === ESPRESSO ? { machine } : { machine, pathStep: null });
          if (MACHINE_VIEWS.has(PRESETS[get().preset].camera)) get().resetCamera();
        },
        setBoilerTemp: (tempC) => set({ boilerTempC: snap(tempC, BOILER_TEMP_RANGE) }),
        setHeaterPower: (heaterW) => set({ heaterW: snap(heaterW, HEATER_POWER_RANGE) }),
        setPathStep: (pathStep) => set({ pathStep }),
        setGrind: (grindUm) => set({ grindUm: snap(grindUm, GRIND_RANGE) }),
      }),
      presetState: presetFields,
    },
    { phase: START_PHASE, ...overrides },
  );
}
