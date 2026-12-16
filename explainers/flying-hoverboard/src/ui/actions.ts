import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { MOMENT_IDS, MOTORS_CHOICES } from '../ids';
import type { ChapterActionId, MomentId } from '../ids';
import { MOMENTS, MOTOR_STOP_S, SPIN_DOWN_S } from '../model';
import type { HoverboardStoreState } from '../state';

const NOTHING_CURRENT = '';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const MOTOR_STOP_LEAD_S = 0.5;
export const MOMENT_TOLERANCE_S = 0.05;
export const MOTORS_REPLAY_S = 9.5;
export const MOTOR_STOP_WINDOW = {
  start: MOTOR_STOP_S - MOTOR_STOP_LEAD_S,
  end: MOTOR_STOP_S + SPIN_DOWN_S,
} as const;

function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false;
}

function pauseAt(state: HoverboardStoreState, phase: number): void {
  state.pause();
  state.setPhase(phase);
}

function showMotorStop(state: HoverboardStoreState): void {
  state.setMotors('oneOut');
  if (prefersReducedMotion()) {
    pauseAt(state, MOTOR_STOP_WINDOW.end);
    return;
  }
  state.setPhase(MOTOR_STOP_WINDOW.start);
  state.play();
}

function seekMoment(state: HoverboardStoreState, moment: MomentId): void {
  if (moment === 'motorStops') showMotorStop(state);
  else pauseAt(state, MOMENTS[moment]);
}

function isShowingMotorStop({ motors, phase }: HoverboardStoreState): boolean {
  const { start, end } = MOTOR_STOP_WINDOW;
  return (
    motors === 'oneOut' && phase >= start - MOMENT_TOLERANCE_S && phase <= end + MOMENT_TOLERANCE_S
  );
}

function isAtMoment(state: HoverboardStoreState, moment: MomentId): boolean {
  if (moment === 'motorStops') return isShowingMotorStop(state);
  return Math.abs(MOMENTS[moment] - state.phase) <= MOMENT_TOLERANCE_S;
}

function momentAt(state: HoverboardStoreState): MomentId | undefined {
  return MOMENT_IDS.find((moment) => isAtMoment(state, moment));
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
