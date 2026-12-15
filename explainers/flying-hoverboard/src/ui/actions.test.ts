import { describe, expect, it } from 'vitest';
import { CHAPTER_ACTION_IDS, MOMENT_IDS } from '../ids';
import { MOMENTS } from '../model';
import { createHoverboardStore } from '../state';
import { CHAPTER_ACTIONS, MOMENT_TOLERANCE_S, MOTORS_REPLAY_S } from './actions';

function setup() {
  const store = createHoverboardStore();
  const run = (id: keyof typeof CHAPTER_ACTIONS, value: string) =>
    CHAPTER_ACTIONS[id].run(store.getState(), value);
  const current = (id: keyof typeof CHAPTER_ACTIONS) =>
    CHAPTER_ACTIONS[id].current?.(store.getState());
  return { store, run, current };
}

describe('chapter actions', () => {
  it('covers every action id', () => {
    expect(Object.keys(CHAPTER_ACTIONS).sort()).toEqual([...CHAPTER_ACTION_IDS].sort());
  });

  it('pauses on each moment and marks it current', () => {
    const { store, run, current } = setup();
    for (const moment of MOMENT_IDS) {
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
