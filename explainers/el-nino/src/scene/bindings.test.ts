import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState, CameraView } from '../ids';
import { createElNinoStore, highlightOf } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const pushed: { state: AssemblyState; view: CameraView }[] = [];
  const elNino = {
    build: vi.fn(async () => {}),
    setState: vi.fn((state: AssemblyState, view: CameraView) => void pushed.push({ state, view })),
    views: { frame: vi.fn() },
  };
  const highlighter = { setHighlight: vi.fn() };
  const labelVisibility = { setWanted: vi.fn() };
  const scene = { elNino, highlighter, labelVisibility, labels: { show: vi.fn() } };
  return {
    scene: scene as unknown as SceneTargets,
    elNino,
    highlighter,
    labelVisibility,
    pushed,
  };
}

describe('el nino bindings', () => {
  it('pushes every change in alternating buffers with the view it needs', async () => {
    const store = createElNinoStore();
    const { scene, pushed } = targets();
    const unbind = await bindStore(store, scene);
    expect(pushed.at(-1)?.view).toBe('tank');
    store.getState().setPhase(9);
    store.getState().showPlace('indonesia');
    const [last, before] = pushed.slice(-2).reverse();
    expect(last.state).not.toBe(before.state);
    expect(last.state.ocean).not.toBe(before.state.ocean);
    expect(before.state.ocean.month).toBe(9);
    expect(last).toMatchObject({ view: 'west', state: { ocean: { run: 'event' } } });
    unbind();
    const { length } = pushed;
    store.getState().setPhase(2);
    expect(pushed).toHaveLength(length);
  });

  it('hands over the new chapter before the camera moves', async () => {
    const store = createElNinoStore();
    const { scene, elNino, pushed } = targets();
    await bindStore(store, scene);
    expect(elNino.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['tank', false]);
    elNino.views.frame.mockImplementation(() =>
      expect(pushed.at(-1)).toMatchObject({ view: 'watch', state: { extras: { kit: true } } }),
    );
    store.getState().applyPreset('ending');
    expect(elNino.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['watch', true]);
  });

  it('lights the parts of a link while it is chosen', async () => {
    const store = createElNinoStore();
    const { scene, highlighter } = targets();
    const unbind = await bindStore(store, scene);
    store.getState().applyPreset('loop');
    expect(highlighter.setHighlight).toHaveBeenLastCalledWith([]);
    store.getState().setLink('trades');
    expect(highlighter.setHighlight).toHaveBeenLastCalledWith(highlightOf({ link: 'trades' }));
    store.getState().setLink('trades');
    expect(highlighter.setHighlight).toHaveBeenLastCalledWith([]);
    store.getState().setLink('storms');
    store.getState().applyPreset('storms');
    expect(highlighter.setHighlight).toHaveBeenLastCalledWith([]);
    unbind();
    highlighter.setHighlight.mockClear();
    store.getState().setLink('trades');
    expect(highlighter.setHighlight).not.toHaveBeenCalled();
  });
});
