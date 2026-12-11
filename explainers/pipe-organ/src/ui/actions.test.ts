import { describe, expect, it } from 'vitest';
import { CHAPTER_ACTION_IDS } from '../ids';
import { createPipeOrganStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';

function setup() {
  const store = createPipeOrganStore();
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

  it('holds the key paused and lets it up playing', () => {
    const { store, run, current } = setup();
    run('key', 'hold');
    expect(store.getState()).toMatchObject({ phase: 700, playing: false });
    expect(current('key')).toBe('hold');
    run('key', 'release');
    expect(store.getState()).toMatchObject({ phase: 820, playing: true });
    expect(current('key')).toBe('');
  });

  it('holds the key without stopping the next chapter', () => {
    const { store, run } = setup();
    run('key', 'hold');
    store.getState().applyPreset('action');
    expect(store.getState().playing).toBe(true);
    run('key', 'hold');
    store.getState().applyPreset('stops');
    store.getState().applyPreset('pipe');
    expect(store.getState().playing).toBe(true);
  });

  it('keeps a pause made by hand after holding the key', () => {
    const { store, run } = setup();
    store.getState().pause();
    run('key', 'hold');
    store.getState().applyPreset('action');
    expect(store.getState().playing).toBe(false);
  });

  it('switches the sound and the blower', () => {
    const { store, run, current } = setup();
    expect(current('sound')).toBe('off');
    run('sound', 'on');
    expect(store.getState().view.sound).toBe(true);
    expect(current('sound')).toBe('on');
    run('blower', 'off');
    expect(store.getState().blower).toBe(false);
    expect(current('blower')).toBe('off');
  });

  it('picks one pipe and toggles stops', () => {
    const { store, run, current } = setup();
    run('pipe', 'trumpet8');
    expect(store.getState().stops).toEqual(['trumpet8']);
    expect(current('pipe')).toBe('trumpet8');
    run('stopOctave4', 'octave4');
    expect(store.getState().stops).toEqual(['octave4', 'trumpet8']);
    expect(current('stopOctave4')).toBe('octave4');
    expect(current('stopMixture')).toBe('');
    expect(current('pipe')).toBe('');
  });
});
