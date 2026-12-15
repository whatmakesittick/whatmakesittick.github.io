import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createStarshipCatchStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

function targets() {
  const states: AssemblyState[] = [];
  const starship = {
    build: vi.fn(async (state: AssemblyState) => void states.push(state)),
    setState: vi.fn((state: AssemblyState) => void states.push(state)),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const scene = {
    starship,
    labelVisibility,
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
    viewport: { onResize: vi.fn(() => () => {}) },
  };
  return { scene: scene as unknown as SceneTargets, starship, labelVisibility, states };
}

describe('starship catch bindings', () => {
  it('builds, frames the chapter and pushes every change in alternating buffers', async () => {
    const store = createStarshipCatchStore();
    const { scene, starship, states } = targets();
    const unbind = await bindStore(store, scene);
    expect(starship.views.frame).toHaveBeenLastCalledWith('towerWide', false, undefined);
    store.getState().setPhase(60);
    const [last, before] = states.slice(-2).reverse();
    expect(last.phase).toBe(60);
    expect(last).not.toBe(before);
    store.getState().applyPreset('ship');
    expect(starship.views.frame).toHaveBeenLastCalledWith('flipChase', true, undefined);
    unbind();
  });

  it('labels only the vehicle in flight', async () => {
    const store = createStarshipCatchStore();
    const { scene, labelVisibility } = targets();
    const unbind = await bindStore(store, scene);
    const [wanted] = labelVisibility.setWanted.mock.lastCall ?? [];
    expect([...wanted]).toContain('booster');
    store.getState().setPhase(90);
    const [shipWanted] = labelVisibility.setWanted.mock.lastCall ?? [];
    expect([...shipWanted]).not.toContain('booster');
    unbind();
  });
});
