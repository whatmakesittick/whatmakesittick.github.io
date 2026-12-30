import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createArtemisStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const pushed: { state: AssemblyState; playing: boolean }[] = [];
  const artemis = {
    build: vi.fn(async () => {}),
    setState: vi.fn(
      (state: AssemblyState, playing: boolean) => void pushed.push({ state, playing }),
    ),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const highlighter = { setHighlight: vi.fn() };
  const scene = { artemis, highlighter, labelVisibility, labels: { show: vi.fn() } };
  return { scene: scene as unknown as SceneTargets, artemis, labelVisibility, pushed };
}

describe('the bindings', () => {
  it('push every change as a state of its own, until they are released', async () => {
    const store = createArtemisStore();
    const { scene, artemis, pushed } = targets();
    const unbind = await bindStore(store, scene);
    expect(artemis.build).toHaveBeenCalledOnce();
    expect(pushed.at(-1)).toMatchObject({ playing: true, state: { view: 'pad', unit: 8 } });
    store.getState().setPhase(26);
    const before = pushed.at(-1)?.state;
    store.getState().step(1);
    expect(pushed.at(-1)).toMatchObject({ playing: false, state: { view: 'climb', unit: 27 } });
    expect(pushed.at(-1)?.state).not.toBe(before);
    unbind();
    const { length } = pushed;
    store.getState().setPhase(2);
    expect(pushed).toHaveLength(length);
  });

  it('hand over the new chapter before the camera moves', async () => {
    const store = createArtemisStore();
    const { scene, artemis, pushed } = targets();
    await bindStore(store, scene);
    expect(artemis.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['pad', false]);
    artemis.views.frame.mockImplementation(() =>
      expect(pushed.at(-1)?.state).toMatchObject({ view: 'booster', unit: 12, look: 'cut' }),
    );
    store.getState().applyPreset('boosters');
    expect(artemis.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['booster', true]);
  });

  it('switch the labels with their toggle', async () => {
    const store = createArtemisStore();
    const { scene, labelVisibility } = targets();
    await bindStore(store, scene);
    const shown = () => labelVisibility.setWanted.mock.lastCall?.[0].size;
    expect(shown()).toBeGreaterThan(0);
    store.getState().toggleView('labels');
    expect(shown()).toBe(0);
  });
});
