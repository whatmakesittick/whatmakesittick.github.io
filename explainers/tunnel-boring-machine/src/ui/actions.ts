import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { FRAMING_IDS, MOMENT_IDS, PRESSURE_IDS } from '../ids';
import type { ChapterActionId, FramingId, MomentId, PressureId } from '../ids';
import { MOMENTS, PRESSURE_SHARES } from '../model';
import type { TunnelStoreState } from '../state';
import { applySoil, soilOf } from './dock';

type Action = ChapterAction<TunnelStoreState>;

const NOTHING_CURRENT = '';
const MOMENT_TOLERANCE_S = 0.05;
const WINDOW_BOTTOM_SHARE = 0;
const WINDOW_TOP_SHARE = 1;

function seekMoment(state: TunnelStoreState, moment: MomentId): void {
  state.pause();
  state.setPhase(MOMENTS[moment]);
}

function momentAt(phase: number): MomentId | undefined {
  return MOMENT_IDS.find((moment) => Math.abs(MOMENTS[moment] - phase) <= MOMENT_TOLERANCE_S);
}

function applyFraming(state: TunnelStoreState, framing: FramingId): void {
  if (state.preset === framing) return;
  const { phase } = state;
  state.applyPreset(framing);
  state.setPhase(phase);
}

export function pressureOf({ supportShare }: TunnelStoreState): PressureId {
  if (supportShare < WINDOW_BOTTOM_SHARE) return 'low';
  return supportShare > WINDOW_TOP_SHARE ? 'high' : 'right';
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  moment: {
    run: (state, value) => seekMoment(state, parseOption(value, MOMENT_IDS)),
    current: (state) => momentAt(state.phase) ?? NOTHING_CURRENT,
  },
  framing: {
    run: (state, value) => applyFraming(state, parseOption(value, FRAMING_IDS)),
    current: (state) => state.preset,
  },
  soil: {
    run: applySoil,
    current: soilOf,
  },
  pressure: {
    run: (state, value) => state.setSupportShare(PRESSURE_SHARES[parseOption(value, PRESSURE_IDS)]),
    current: pressureOf,
  },
};
