import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createStationStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const states: AssemblyState[] = [];
  const station = {
    build: vi.fn(async (state: AssemblyState) => void states.push(state)),
    setState: vi.fn((state: AssemblyState) => void states.push(state)),
    views: { frame: vi.fn() },
  };
  const scene = {
    station,
    labelVisibility: { setWanted: vi.fn() },
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
  };
  return { scene: scene as unknown as SceneTargets, station, states };
}

describe('space station bindings', () => {
  it('pushes every change in alternating buffers and the state before the camera', async () => {
    const store = createStationStore();
    const { scene, station, states } = targets();
    const unbind = await bindStore(store, scene);
    expect(station.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['station', false]);
    store.getState().setPhase(9);
    const [last, before] = states.slice(-2).reverse();
    expect(last).not.toBe(before);
    expect(last.run.phase).toBe(9);
    station.views.frame.mockImplementation(() => expect(states.at(-1)?.look).toBe('infrared'));
    store.getState().applyPreset('down');
    expect(station.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['loops', true]);
    unbind();
    const { length } = states;
    store.getState().setPhase(2);
    expect(states).toHaveLength(length);
  });

  it('hands the slider and the turning joints to the scene', async () => {
    const store = createStationStore();
    const { scene, states } = targets();
    await bindStore(store, scene);
    store.getState().applyPreset('shine');
    expect(states.at(-1)?.run.wings.port.joint).not.toBe(0);
    store.getState().setRadiatorTemperature(0);
    expect(states.at(-1)?.run.wings.port.temperature).toBe(0);
  });
});
