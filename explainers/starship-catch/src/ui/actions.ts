import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { BURN_ENGINE_IDS, FRAMING_IDS, MOMENT_IDS } from '../ids';
import type { ChapterActionId, FramingId, MomentId, PresetId } from '../ids';
import { MOMENTS } from '../model';
import type { StarshipCatchStoreState } from '../state';
import { applyVehicleChoice, vehicleOf } from './dock';

type Action = ChapterAction<StarshipCatchStoreState>;

const NOTHING_CURRENT = '';
export const MOMENT_TOLERANCE_S = 0.05;

const FRAMING_PRESETS: Readonly<Record<FramingId, PresetId>> = { plume: 'burn', bay: 'burnBay' };

function seekMoment(state: StarshipCatchStoreState, moment: MomentId): void {
  state.pause();
  state.setPhase(MOMENTS[moment]);
}

function momentAt(phase: number): MomentId | undefined {
  return MOMENT_IDS.find((moment) => Math.abs(MOMENTS[moment] - phase) <= MOMENT_TOLERANCE_S);
}

function applyFraming(state: StarshipCatchStoreState, framing: FramingId): void {
  const preset = FRAMING_PRESETS[framing];
  if (state.preset === preset) return;
  const { phase } = state;
  state.applyPreset(preset);
  state.setPhase(phase);
}

export function framingOf({ preset }: StarshipCatchStoreState): FramingId {
  return preset === FRAMING_PRESETS.bay ? 'bay' : 'plume';
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  vehicle: {
    run: (state, value) => {
      applyVehicleChoice(state, value);
      state.play();
    },
    current: vehicleOf,
  },
  moment: {
    run: (state, value) => seekMoment(state, parseOption(value, MOMENT_IDS)),
    current: (state) => momentAt(state.phase) ?? NOTHING_CURRENT,
  },
  engines: {
    run: (state, value) => state.setBurnEngines(parseOption(value, BURN_ENGINE_IDS)),
    current: (state) => state.burnEngines,
  },
  framing: {
    run: (state, value) => applyFraming(state, parseOption(value, FRAMING_IDS)),
    current: framingOf,
  },
};
