import { describe, expect, it, vi } from 'vitest';
import { REST_UNITS } from '../model/clock';
import { createTornadoStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';
import type { Source } from './controller';

function targets() {
  const pushed: Source[] = [];
  const tornado = {
    build: vi.fn(async () => {}),
    setState: vi.fn((source: Source) => void pushed.push(source)),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const highlighter = { setHighlight: vi.fn() };
  const scene = { tornado, highlighter, labelVisibility, labels: { show: vi.fn() } };
  return { scene: scene as unknown as SceneTargets, tornado, labelVisibility, pushed };
}

describe('the bindings', () => {
  it('push every change until they are released', async () => {
    const store = createTornadoStore();
    const { scene, tornado, pushed } = targets();
    const unbind = await bindStore(store, scene);
    expect(tornado.build).toHaveBeenCalledOnce();
    expect(pushed.at(-1)).toMatchObject({ playing: true, preset: 'storm' });
    store.getState().setPhase(26);
    store.getState().step(1);
    expect(pushed.at(-1)).toMatchObject({ playing: false, phase: 27, held: false });
    unbind();
    const { length } = pushed;
    store.getState().setPhase(2);
    expect(pushed).toHaveLength(length);
  });

  it('hand over the new chapter before the camera moves', async () => {
    const store = createTornadoStore();
    const { scene, tornado, pushed } = targets();
    await bindStore(store, scene);
    expect(tornado.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['whole', false]);
    tornado.views.frame.mockImplementation(() =>
      expect(pushed.at(-1)).toMatchObject({ preset: 'spin', phase: REST_UNITS.spin }),
    );
    store.getState().applyPreset('spin');
    expect(tornado.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['ring', true]);
  });

  it('switch the labels with their toggle', async () => {
    const store = createTornadoStore();
    const { scene, labelVisibility } = targets();
    await bindStore(store, scene);
    const shown = () => labelVisibility.setWanted.mock.lastCall?.[0].size;
    expect(shown()).toBeGreaterThan(0);
    store.getState().toggleView('labels');
    expect(shown()).toBe(0);
  });
});
