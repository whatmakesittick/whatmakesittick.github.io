import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { FRAMING_IDS, MOMENT_IDS } from '../ids';
import type { ChapterActionId, FramingId, MomentId, PresetId } from '../ids';
import { MOMENTS } from '../model';
import type { AirTaxiStoreState } from '../state';
import { applyPropellers, propellersOf } from './dock';

type Action = ChapterAction<AirTaxiStoreState>;

const NOTHING_CURRENT = '';
const MOMENT_TOLERANCE_S = 0.05;

export const FRAMING_PRESETS: Readonly<Record<FramingId, PresetId>> = {
  side: 'tilt',
  linkage: 'linkageClose',
  pod: 'podClose',
  chase: 'wing',
};

function seekMoment(state: AirTaxiStoreState, moment: MomentId): void {
  state.pause();
  state.setPhase(MOMENTS[moment]);
}

export function momentAt(phase: number): MomentId | undefined {
  return MOMENT_IDS.find((moment) => Math.abs(MOMENTS[moment] - phase) <= MOMENT_TOLERANCE_S);
}

function applyFraming(state: AirTaxiStoreState, framing: FramingId): void {
  const preset = FRAMING_PRESETS[framing];
  if (state.preset === preset) return;
  const { phase } = state;
  state.applyPreset(preset);
  state.setPhase(phase);
}

function framingOf({ preset }: AirTaxiStoreState): FramingId | undefined {
  return FRAMING_IDS.find((framing) => FRAMING_PRESETS[framing] === preset);
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  framing: {
    run: (state, value) => applyFraming(state, parseOption(value, FRAMING_IDS)),
    current: (state) => framingOf(state) ?? NOTHING_CURRENT,
  },
  moment: {
    run: (state, value) => seekMoment(state, parseOption(value, MOMENT_IDS)),
    current: (state) => momentAt(state.phase) ?? NOTHING_CURRENT,
  },
  propellers: {
    run: applyPropellers,
    current: propellersOf,
  },
};
