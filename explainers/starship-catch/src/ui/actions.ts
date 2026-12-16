import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { BURN_ENGINE_IDS, FRAMING_IDS, MOMENT_IDS } from '../ids';
import type { ChapterActionId, FramingId, MomentId, PresetId } from '../ids';
import { ENGINE_RAMP_DOWN_S, ENGINE_RAMP_UP_S, MOMENTS, SETTLE_S } from '../model';
import type { StarshipCatchStoreState } from '../state';
import { applyVehicleChoice, vehicleOf } from './dock';

type Action = ChapterAction<StarshipCatchStoreState>;

const NOTHING_CURRENT = '';
const MOMENT_TOLERANCE_S = 0.05;
const AT_ONCE_S = 0;
const ENGINE_STEP_SETTLE_S = Math.max(ENGINE_RAMP_UP_S, ENGINE_RAMP_DOWN_S);
const CATCH_SETTLE_S = Math.max(SETTLE_S, ENGINE_RAMP_DOWN_S);

const MOMENT_SETTLE_S: Readonly<Record<MomentId, number>> = {
  relight: ENGINE_STEP_SETTLE_S,
  fiveEngines: ENGINE_STEP_SETTLE_S,
  threeEngines: ENGINE_STEP_SETTLE_S,
  armsClose: AT_ONCE_S,
  caught: CATCH_SETTLE_S,
  flipStart: AT_ONCE_S,
  upright: AT_ONCE_S,
  twoEngines: ENGINE_STEP_SETTLE_S,
  shipArmsClose: AT_ONCE_S,
  shipCaught: CATCH_SETTLE_S,
};

const FRAMING_PRESETS: Readonly<Record<FramingId, PresetId>> = { plume: 'burn', bay: 'burnBay' };

export function settledPhase(moment: MomentId): number {
  return MOMENTS[moment] + MOMENT_SETTLE_S[moment];
}

function seekMoment(state: StarshipCatchStoreState, moment: MomentId): void {
  state.pause();
  state.setPhase(settledPhase(moment));
}

function momentAt(phase: number): MomentId | undefined {
  return MOMENT_IDS.find((moment) => Math.abs(settledPhase(moment) - phase) <= MOMENT_TOLERANCE_S);
}

function applyFraming(state: StarshipCatchStoreState, framing: FramingId): void {
  const preset = FRAMING_PRESETS[framing];
  if (state.preset === preset) return;
  const { phase } = state;
  state.applyPreset(preset);
  state.setPhase(phase);
}

function framingOf({ preset }: StarshipCatchStoreState): FramingId {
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
