import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createAirTaxiStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const states: AssemblyState[] = [];
  const airTaxi = {
    build: vi.fn(async (state: AssemblyState) => void states.push(state)),
    setState: vi.fn((state: AssemblyState) => void states.push(state)),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const scene = {
    airTaxi,
    labelVisibility,
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
  };
  return { scene: scene as unknown as SceneTargets, airTaxi, states };
}

describe('air taxi bindings', () => {
  it('builds, frames the chapter and pushes every change in alternating buffers', async () => {
    const store = createAirTaxiStore();
    const { scene, airTaxi, states } = targets();
    const unbind = await bindStore(store, scene);
    expect(airTaxi.views.frame).toHaveBeenLastCalledWith('padLow', false, undefined);
    store.getState().setPhase(60);
    const [last, before] = states.slice(-2).reverse();
    expect(last.phase).toBe(60);
    expect(last).not.toBe(before);
    store.getState().applyPreset('failure');
    expect(airTaxi.views.frame).toHaveBeenLastCalledWith('failureTop', true, undefined);
    expect(states.at(-1)?.flight.stopped.filter(Boolean)).toHaveLength(2);
    unbind();
  });

  it('passes the early tilt to the flight the scene draws', async () => {
    const store = createAirTaxiStore();
    const { scene, states } = targets();
    const unbind = await bindStore(store, scene);
    store.getState().applyPreset('handover');
    store.getState().setPhase(38);
    store.getState().setEarlyTilt(30);
    expect(states.at(-1)?.flight.forces.shortfall).toBeGreaterThan(0.2);
    unbind();
  });
});
