import { describe, expect, it } from 'vitest';
import { MOMENT_IDS } from '../ids';
import type { CameraView, ChapterActionId, PresetId } from '../ids';
import { FIT_KEYS, MOMENTS } from '../model';
import { createHumanoidRobotStore } from '../state';
import type { HumanoidRobotStore } from '../state';
import { momentAt } from '../timeline';
import { CHAPTER_ACTIONS, REPLAY_FROM_S, activeCameraView, createChapterActions } from './actions';
import { ROBOT_CHOICES, VIEW_TOGGLES } from './dock';

const [fitChoice] = ROBOT_CHOICES;
const FIT_S = 14.5;
const WALK_S = 4.2;

function pausedIn(preset: PresetId): HumanoidRobotStore {
  const store = createHumanoidRobotStore();
  store.getState().applyPreset(preset);
  store.getState().pause();
  return store;
}

function act(store: HumanoidRobotStore, id: ChapterActionId, value: string): void {
  CHAPTER_ACTIONS[id].run(store.getState(), value);
}

function current(store: HumanoidRobotStore, id: ChapterActionId): string | undefined {
  return CHAPTER_ACTIONS[id].current?.(store.getState());
}

describe('humanoid robot dock', () => {
  it('switches the first try anywhere without moving the scrubber or the play state', () => {
    const store = pausedIn('fit');
    store.getState().setPhase(FIT_S);
    expect(fitChoice.select(store.getState())).toBe('clean');
    fitChoice.apply(store.getState(), 'miss');
    expect(store.getState()).toMatchObject({ fit: 'miss', phase: FIT_S, playing: false });
    expect(fitChoice.select(store.getState())).toBe('miss');
    expect(fitChoice.shortcut).toBe('P');
    expect(fitChoice.options.map(({ labelKey }) => labelKey)).toEqual([
      'controls.fitOptions.clean',
      'controls.fitOptions.miss',
    ]);
  });

  it('toggles shell, forces, cables and labels with their own keys and icons', () => {
    expect(VIEW_TOGGLES.map(({ view, shortcut }) => `${view}:${shortcut}`)).toEqual([
      'shell:S',
      'forces:F',
      'cables:C',
      'labels:L',
    ]);
    expect(new Set(VIEW_TOGGLES.map(({ icon }) => icon)).size).toBe(VIEW_TOGGLES.length);
  });

  it('ends the shell reveal when the shell toggle is pressed', () => {
    const store = pausedIn('body');
    expect(store.getState()).toMatchObject({ reveal: true, view: { shell: false } });
    store.getState().toggleView('shell');
    expect(store.getState()).toMatchObject({ reveal: false, view: { shell: true } });
  });
});

describe('humanoid robot chapter actions', () => {
  it('pauses on a moment and marks it current only there', () => {
    const store = pausedIn('body');
    MOMENT_IDS.forEach((moment) => {
      act(store, 'moment', moment);
      expect(store.getState()).toMatchObject({ playing: false, phase: MOMENTS[moment] });
      expect(current(store, 'moment')).toBe(moment);
    });
    store.getState().setPhase(MOMENTS.kneeFlex + 0.04);
    expect(momentAt(store.getState().phase)).toBe('kneeFlex');
    store.getState().setPhase(MOMENTS.kneeFlex + 0.2);
    expect(current(store, 'moment')).toBe('');
  });

  it('marks the framing whose camera the chapter already uses', () => {
    expect(current(pausedIn('body'), 'framing')).toBe('walker');
    expect(current(pausedIn('walk'), 'framing')).toBe('side');
    expect(current(pausedIn('fit'), 'framing')).toBe('bay');
    expect(current(pausedIn('knee'), 'framing')).toBe('');
    expect(current(pausedIn('real'), 'framing')).toBe('');
  });

  it('changes the framing without moving the scrubber or the chapter controls', () => {
    const store = pausedIn('walk');
    store.getState().setPhase(WALK_S);
    act(store, 'gait', 'flat');
    act(store, 'framing', 'sole');
    expect(store.getState()).toMatchObject({ preset: 'soleView', phase: WALK_S, gait: 'flat' });
    expect(current(store, 'framing')).toBe('sole');
    act(store, 'framing', 'side');
    expect(store.getState()).toMatchObject({ preset: 'sideView', phase: WALK_S, gait: 'flat' });
    expect(current(store, 'framing')).toBe('side');
  });

  it('reads the framing from a camera getter when one is given', () => {
    let camera: CameraView = 'robotEye';
    const actions = createChapterActions(() => camera);
    const state = pausedIn('fit').getState();
    expect(actions.framing.current?.(state)).toBe('eye');
    camera = 'openBody';
    expect(actions.framing.current?.(state)).toBe('open');
    expect(activeCameraView(state)).toBe('bayClose');
  });

  it('sets the focus, the gait, the grip and the first try from the chips', () => {
    const store = pausedIn('fit');
    const cases: readonly (readonly [ChapterActionId, string])[] = [
      ['focus', 'linear'],
      ['gait', 'flat'],
      ['grip', 'light'],
      ['fit', 'miss'],
    ];
    cases.forEach(([id, value]) => {
      act(store, id, value);
      expect(current(store, id)).toBe(value);
    });
    expect(store.getState()).toMatchObject({
      focus: 'linear',
      gait: 'flat',
      grip: 'light',
      fit: 'miss',
    });
  });

  it('replays the lift from either grip chip so the slip or the hold shows at once', () => {
    (['light', 'right'] as const).forEach((grip) => {
      const store = pausedIn('fit');
      store.getState().setGrip(grip === 'light' ? 'right' : 'light');
      store.getState().setPhase(MOMENTS.kneeFlex);
      act(store, 'grip', grip);
      expect(store.getState()).toMatchObject({ grip, phase: FIT_KEYS.reachStart, playing: true });
    });
    expect(REPLAY_FROM_S.grip).toBeLessThan(FIT_KEYS.liftSlip);
  });

  it('replays the fit from either first try chip, the dock choice only sets it', () => {
    (['miss', 'clean'] as const).forEach((fit) => {
      const store = pausedIn('fit');
      store.getState().setFit(fit === 'miss' ? 'clean' : 'miss');
      store.getState().setPhase(MOMENTS.kneeFlex);
      act(store, 'fit', fit);
      expect(store.getState()).toMatchObject({ fit, phase: FIT_KEYS.prePin, playing: true });
    });
    expect(REPLAY_FROM_S.fit).toBeLessThan(FIT_KEYS.bump);
  });

  it('leaves the scene alone when the pressed chip is already current', () => {
    const store = pausedIn('fit');
    store.getState().setPhase(FIT_S);
    act(store, 'grip', 'right');
    act(store, 'fit', 'clean');
    expect(store.getState()).toMatchObject({ phase: FIT_S, playing: false });
  });

  it('keeps the reveal of the first chapter when its own framing chip is pressed', () => {
    const store = pausedIn('body');
    act(store, 'framing', 'walker');
    expect(store.getState()).toMatchObject({ preset: 'body', reveal: true });
  });
});
