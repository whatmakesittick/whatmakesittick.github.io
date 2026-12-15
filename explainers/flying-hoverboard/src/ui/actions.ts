import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { MOMENT_IDS, MOTORS_CHOICES } from '../ids';
import type { ChapterActionId, MomentId } from '../ids';
import { MOMENTS } from '../model';
import type { HoverboardStoreState } from '../state';

const NOTHING_CURRENT = '';
export const MOMENT_TOLERANCE_S = 0.05;
export const MOTORS_REPLAY_S = 9.5;

function seekMoment(state: HoverboardStoreState, moment: MomentId): void {
  state.pause();
  state.setPhase(MOMENTS[moment]);
}

function momentAt(state: HoverboardStoreState): MomentId | undefined {
  return MOMENT_IDS.find((moment) => Math.abs(MOMENTS[moment] - state.phase) <= MOMENT_TOLERANCE_S);
}

function replayWithMotors(state: HoverboardStoreState, value: string): void {
  state.setMotors(parseOption(value, MOTORS_CHOICES));
  state.setPhase(MOTORS_REPLAY_S);
  state.play();
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, ChapterAction<HoverboardStoreState>> = {
  moment: {
    run: (state, value) => seekMoment(state, parseOption(value, MOMENT_IDS)),
    current: (state) => momentAt(state) ?? NOTHING_CURRENT,
  },
  motors: {
    run: replayWithMotors,
    current: (state) => state.motors,
  },
};
