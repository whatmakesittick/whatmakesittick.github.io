import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createTunnelStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';

const PUSHING_S = 20;

function targets() {
  const states: AssemblyState[] = [];
  const tunnel = {
    build: vi.fn(async (state: AssemblyState) => void states.push(state)),
    setState: vi.fn((state: AssemblyState) => void states.push(state)),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const scene = {
    tunnel,
    labelVisibility,
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
  };
  return { scene: scene as unknown as SceneTargets, tunnel, labelVisibility, states };
}

function lastWanted(setWanted: ReturnType<typeof vi.fn>): string[] {
  const [wanted] = setWanted.mock.lastCall ?? [];
  return [...(wanted ?? [])];
}

describe('tunnel boring machine bindings', () => {
  it('builds, frames the chapter and pushes every change in alternating buffers', async () => {
    const store = createTunnelStore();
    const { scene, tunnel, states } = targets();
    const unbind = await bindStore(store, scene);
    expect(tunnel.views.frame).toHaveBeenLastCalledWith('faceFront', false, undefined);
    store.getState().setPhase(PUSHING_S);
    const [last, before] = states.slice(-2).reverse();
    expect(last.phase).toBe(PUSHING_S);
    expect(last).not.toBe(before);
    expect(last.cut).toBe('face');
    store.getState().applyPreset('breakthrough');
    expect(tunnel.views.frame).toHaveBeenLastCalledWith('shaftLow', true, undefined);
    expect(states.at(-1)?.cut).toBe('none');
    unbind();
  });

  it('hands the controller the new phase before it frames a chapter', async () => {
    const store = createTunnelStore();
    const { scene, tunnel, states } = targets();
    const unbind = await bindStore(store, scene);
    tunnel.views.frame.mockImplementation(() => {
      expect(states.at(-1)?.phase).toBe(store.getState().phase);
    });
    store.getState().applyPreset('breakthrough');
    expect(tunnel.views.frame).toHaveBeenCalledTimes(2);
    unbind();
  });

  it('labels the forces only while they are shown', async () => {
    const store = createTunnelStore();
    const { scene, labelVisibility } = targets();
    const unbind = await bindStore(store, scene);
    store.getState().applyPreset('push');
    expect(lastWanted(labelVisibility.setWanted)).toContain('forceArrows');
    store.getState().setView({ forces: false });
    expect(lastWanted(labelVisibility.setWanted)).not.toContain('forceArrows');
    unbind();
  });
});
