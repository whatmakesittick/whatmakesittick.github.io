import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createStarlinkStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const pushed: AssemblyState[] = [];
  const starlink = {
    build: vi.fn(async () => {}),
    setState: vi.fn((state: AssemblyState) => void pushed.push(state)),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const highlighter = { setHighlight: vi.fn() };
  const scene = { starlink, highlighter, labelVisibility, labels: { show: vi.fn() } };
  return { scene: scene as unknown as SceneTargets, starlink, labelVisibility, pushed };
}

describe('starlink bindings', () => {
  it('pushes every change as a state of its own', async () => {
    const store = createStarlinkStore();
    const { scene, starlink, pushed } = targets();
    const unbind = await bindStore(store, scene);
    expect(starlink.build).toHaveBeenCalledOnce();
    expect(pushed.at(-1)?.view).toBe('deck');
    store.getState().setPhase(26);
    const before = pushed.at(-1);
    store.getState().setPhase(27);
    const last = pushed.at(-1);
    expect(last).not.toBe(before);
    expect(last?.path).toBe(before?.path);
    expect(last?.message.ms).toBeGreaterThan(before?.message.ms ?? Infinity);
    expect(last?.view).toBe('route');
    unbind();
    const { length } = pushed;
    store.getState().setPhase(2);
    expect(pushed).toHaveLength(length);
  });

  it('hands over the new chapter before the camera moves', async () => {
    const store = createStarlinkStore();
    const { scene, starlink, pushed } = targets();
    await bindStore(store, scene);
    expect(starlink.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['deck', false]);
    starlink.views.frame.mockImplementation(() =>
      expect(pushed.at(-1)).toMatchObject({ view: 'globe', message: { ms: 0 } }),
    );
    store.getState().applyPreset('net');
    expect(starlink.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['globe', true]);
  });

  it('switches the labels with their toggle', async () => {
    const store = createStarlinkStore();
    const { scene, labelVisibility } = targets();
    await bindStore(store, scene);
    const shown = () => labelVisibility.setWanted.mock.lastCall?.[0].size;
    expect(shown()).toBeGreaterThan(0);
    store.getState().toggleView('labels');
    expect(shown()).toBe(0);
  });
});
