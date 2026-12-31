import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { START_UNITS } from '../model';
import { createAuroraStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const pushed: AssemblyState[] = [];
  const aurora = {
    build: vi.fn(async () => {}),
    setState: vi.fn((state: AssemblyState) => void pushed.push(state)),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const highlighter = { setHighlight: vi.fn() };
  const scene = { aurora, highlighter, labelVisibility, labels: { show: vi.fn() } };
  return { scene: scene as unknown as SceneTargets, aurora, labelVisibility, pushed };
}

describe('the bindings', () => {
  it('push every change as a state of its own, until they are released', async () => {
    const store = createAuroraStore();
    const { scene, aurora, pushed } = targets();
    const unbind = await bindStore(store, scene);
    expect(aurora.build).toHaveBeenCalledOnce();
    expect(pushed.at(-1)).toMatchObject({ view: 'sky', unit: START_UNITS.curtains });
    const before = pushed.at(-1);
    store.getState().step(1);
    expect(pushed.at(-1)).toMatchObject({ view: 'sky', unit: START_UNITS.curtains + 1 });
    expect(pushed.at(-1)).not.toBe(before);
    unbind();
    const { length } = pushed;
    store.getState().setPhase(2);
    expect(pushed).toHaveLength(length);
  });

  it('hand over the new chapter before the camera moves', async () => {
    const store = createAuroraStore();
    const { scene, aurora, pushed } = targets();
    await bindStore(store, scene);
    aurora.views.frame.mockImplementation(() =>
      expect(pushed.at(-1)).toMatchObject({ view: 'tail', sight: 'field' }),
    );
    store.getState().applyPreset('tail');
    expect(aurora.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['tail', true]);
  });

  it('switch the names with their toggle', async () => {
    const store = createAuroraStore();
    const { scene, labelVisibility } = targets();
    await bindStore(store, scene);
    const shown = () => labelVisibility.setWanted.mock.lastCall?.[0].size;
    expect(shown()).toBeGreaterThan(0);
    store.getState().toggleView('labels');
    expect(shown()).toBe(0);
  });
});
