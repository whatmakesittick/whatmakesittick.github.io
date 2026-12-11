import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createPipeOrganStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

async function bound() {
  const frame = vi.fn();
  const setState = vi.fn<(state: AssemblyState) => void>();
  const targets: SceneTargets = {
    organ: { build: async () => undefined, setState, views: { frame } },
    labelVisibility: { setWanted: vi.fn() },
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
  };
  const store = createPipeOrganStore({ playing: false });
  const dispose = await bindStore(store, targets);
  return { frame, setState, store, dispose };
}

describe('pipe organ scene bindings', () => {
  it('hands two states over in turns', async () => {
    const { setState, store } = await bound();
    setState.mockClear();
    [100, 200, 300].forEach((phase) => store.getState().setPhase(phase));
    const states = setState.mock.calls.map(([state]) => state);
    expect(states[0]).not.toBe(states[1]);
    expect(states[2]).toBe(states[0]);
    expect(states[2].phase).toBe(300);
  });

  it.each(['action', 'stops'])('frames again on a new note in %s', async (preset) => {
    const { frame, store } = await bound();
    store.getState().applyPreset(preset);
    frame.mockClear();
    store.getState().setNote(60);
    expect(frame).toHaveBeenCalledTimes(1);
  });

  it('keeps the camera on a new note in the other chapters', async () => {
    const { frame, store } = await bound();
    store.getState().applyPreset('length');
    frame.mockClear();
    store.getState().setNote(60);
    expect(frame).not.toHaveBeenCalled();
  });

  it('stops listening when unbound', async () => {
    const { setState, store, dispose } = await bound();
    dispose();
    setState.mockClear();
    store.getState().setPhase(500);
    expect(setState).not.toHaveBeenCalled();
  });
});
