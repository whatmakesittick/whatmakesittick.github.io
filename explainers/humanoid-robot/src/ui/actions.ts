import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { FOCUS_IDS, FRAMING_IDS, GAIT_IDS, GRIP_IDS, MOMENT_IDS } from '../ids';
import type { CameraView, ChapterActionId, FramingId, MomentId } from '../ids';
import { FIT_KEYS, MOMENTS } from '../model';
import { FRAMING_PRESETS, PRESETS } from '../state';
import type { HumanoidRobotStoreState } from '../state';
import { momentAt } from '../timeline';
import { applyFit, fitOf } from './dock';

type Action = ChapterAction<HumanoidRobotStoreState>;

export type CameraViewOf = (state: HumanoidRobotStoreState) => CameraView;

const NOTHING_CURRENT = '';

export const REPLAY_FROM_S = {
  grip: FIT_KEYS.reachStart,
  fit: FIT_KEYS.prePin,
} as const;

export function activeCameraView({ preset }: HumanoidRobotStoreState): CameraView {
  return PRESETS[preset].camera;
}

function seekMoment(state: HumanoidRobotStoreState, moment: MomentId): void {
  state.pause();
  state.setPhase(MOMENTS[moment]);
}

function replayFrom(state: HumanoidRobotStoreState, seconds: number): void {
  state.setPhase(seconds);
  state.play();
}

function replayGrip(state: HumanoidRobotStoreState, value: string): void {
  state.setGrip(parseOption(value, GRIP_IDS));
  replayFrom(state, REPLAY_FROM_S.grip);
}

function replayFit(state: HumanoidRobotStoreState, value: string): void {
  applyFit(state, value);
  replayFrom(state, REPLAY_FROM_S.fit);
}

function applyFraming(state: HumanoidRobotStoreState, framing: FramingId): void {
  const preset = FRAMING_PRESETS[framing];
  if (state.preset === preset) return;
  const { phase } = state;
  state.applyPreset(preset);
  state.setPhase(phase);
}

export function framingOf(
  state: HumanoidRobotStoreState,
  cameraOf: CameraViewOf = activeCameraView,
): FramingId | undefined {
  const camera = cameraOf(state);
  return FRAMING_IDS.find((framing) => PRESETS[FRAMING_PRESETS[framing]].camera === camera);
}

function unlessCurrent({ run, current }: Required<Action>): Action {
  return {
    run: (state, value) => {
      if (current(state) !== value) run(state, value);
    },
    current,
  };
}

export function createChapterActions(
  cameraOf: CameraViewOf = activeCameraView,
): Record<ChapterActionId, Action> {
  return {
    moment: unlessCurrent({
      run: (state, value) => seekMoment(state, parseOption(value, MOMENT_IDS)),
      current: (state) => momentAt(state.phase) ?? NOTHING_CURRENT,
    }),
    framing: unlessCurrent({
      run: (state, value) => applyFraming(state, parseOption(value, FRAMING_IDS)),
      current: (state) => framingOf(state, cameraOf) ?? NOTHING_CURRENT,
    }),
    focus: unlessCurrent({
      run: (state, value) => state.setFocus(parseOption(value, FOCUS_IDS)),
      current: (state) => state.focus,
    }),
    gait: unlessCurrent({
      run: (state, value) => state.setGait(parseOption(value, GAIT_IDS)),
      current: (state) => state.gait,
    }),
    grip: unlessCurrent({
      run: replayGrip,
      current: (state) => state.grip,
    }),
    fit: unlessCurrent({
      run: replayFit,
      current: fitOf,
    }),
  };
}

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = createChapterActions();
