import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAPTER_ACTION_IDS, MOMENT_IDS } from '../ids';
import { MOMENTS, MOTOR_STOP_S } from '../model';
import { createHoverboardStore } from '../state';
import { CHAPTER_ACTIONS, MOMENT_TOLERANCE_S, MOTORS_REPLAY_S, MOTOR_STOP_WINDOW } from './actions';

const PAUSED_MOMENTS = MOMENT_IDS.filter((moment) => moment !== 'motorStops');

function prefersReducedMotion(reduced: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced, media: query }));
}

function setup() {
  const store = createHoverboardStore();
  const run = (id: keyof typeof CHAPTER_ACTIONS, value: string) =>
    CHAPTER_ACTIONS[id].run(store.getState(), value);
  const current = (id: keyof typeof CHAPTER_ACTIONS) =>
    CHAPTER_ACTIONS[id].current?.(store.getState());
  return { store, run, current };
}

describe('chapter actions', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('covers every action id', () => {
    expect(Object.keys(CHAPTER_ACTIONS).sort()).toEqual([...CHAPTER_ACTION_IDS].sort());
  });

  it('pauses on each moment and marks it current', () => {
    const { store, run, current } = setup();
    for (const moment of PAUSED_MOMENTS) {
      store.getState().play();
      run('moment', moment);
      expect(store.getState()).toMatchObject({ phase: MOMENTS[moment], playing: false });
      expect(current('moment')).toBe(moment);
    }
  });

  it('lets a moment go once the phase moves past the tolerance', () => {
    const { store, run, current } = setup();
    run('moment', 'cruising');
    store.getState().setPhase(MOMENTS.cruising + MOMENT_TOLERANCE_S / 2);
    expect(current('moment')).toBe('cruising');
    store.getState().setPhase(MOMENTS.cruising + 2 * MOMENT_TOLERANCE_S);
    expect(current('moment')).toBe('');
  });

  it('plays the motor stop from just before it happens', () => {
    const { store, run, current } = setup();
    store.getState().applyPreset('failure');
    store.getState().pause();
    run('moment', 'motorStops');
    expect(store.getState()).toMatchObject({ phase: 10.5, playing: true });
    expect(current('moment')).toBe('motorStops');
  });

  it('takes one motor out when the reader had all ten running', () => {
    const { store, run, current } = setup();
    store.getState().applyPreset('failure');
    store.getState().setMotors('all');
    run('moment', 'motorStops');
    expect(store.getState()).toMatchObject({ motors: 'oneOut', phase: 10.5 });
    expect(current('moment')).toBe('motorStops');
  });

  it('rests after the motor stop with reduced motion', () => {
    prefersReducedMotion(true);
    const { store, run, current } = setup();
    store.getState().applyPreset('failure');
    run('moment', 'motorStops');
    expect(store.getState()).toMatchObject({ phase: 13.5, playing: false });
    expect(current('moment')).toBe('motorStops');
  });

  it('marks the motor stop only while one motor is out and it is stopping', () => {
    const { store, current } = setup();
    store.getState().pause();
    store.getState().setMotors('oneOut');
    store.getState().setPhase(MOTOR_STOP_S + 1);
    expect(current('moment')).toBe('motorStops');
    store.getState().setPhase(MOTOR_STOP_WINDOW.end + 2 * MOMENT_TOLERANCE_S);
    expect(current('moment')).toBe('');
    store.getState().setPhase(MOTOR_STOP_S + 1);
    store.getState().setMotors('all');
    expect(current('moment')).toBe('');
  });

  it('replays the hover with the chosen motors', () => {
    const { store, run, current } = setup();
    store.getState().pause();
    store.getState().setPhase(40);
    run('motors', 'oneOut');
    expect(store.getState()).toMatchObject({
      motors: 'oneOut',
      phase: MOTORS_REPLAY_S,
      playing: true,
    });
    expect(current('motors')).toBe('oneOut');
    run('motors', 'all');
    expect(current('motors')).toBe('all');
  });

  it('rejects unknown values', () => {
    const { run } = setup();
    expect(() => run('moment', 'takeOff')).toThrow();
    expect(() => run('motors', 'two')).toThrow();
  });
});
