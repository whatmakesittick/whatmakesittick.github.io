import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState, CameraView } from '../ids';
import { createFireworkStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const pushed: { state: AssemblyState; view: CameraView }[] = [];
  const firework = {
    build: vi.fn(async () => {}),
    setState: vi.fn((state: AssemblyState, view: CameraView) => void pushed.push({ state, view })),
    views: { frame: vi.fn() },
  };
  const scene = {
    firework,
    labelVisibility: { setWanted: vi.fn() },
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
  };
  return { scene: scene as unknown as SceneTargets, firework, pushed };
}

describe('firework bindings', () => {
  it('pushes every change in alternating buffers with the view it needs', async () => {
    const store = createFireworkStore();
    const { scene, pushed } = targets();
    const unbind = await bindStore(store, scene);
    expect(pushed.at(-1)?.view).toBe('bench');
    store.getState().setPhase(9);
    const [last, before] = pushed.slice(-2).reverse();
    expect(last.state).not.toBe(before.state);
    expect(last).toMatchObject({ view: 'tube', state: { phase: 9, reading: { beat: 'launch' } } });
    unbind();
    const { length } = pushed;
    store.getState().setPhase(2);
    expect(pushed).toHaveLength(length);
  });

  it('hands over the new chapter before the camera moves', async () => {
    const store = createFireworkStore();
    const { scene, firework, pushed } = targets();
    await bindStore(store, scene);
    expect(firework.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['bench', false]);
    firework.views.frame.mockImplementation(() =>
      expect(pushed.at(-1)).toMatchObject({ view: 'ride', state: { packing: 'heart' } }),
    );
    store.getState().applyPreset('pattern');
    expect(firework.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['ride', true]);
  });
});
