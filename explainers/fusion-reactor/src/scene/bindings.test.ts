import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { createFusionStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';
import { PresentLabels, partsInPicture } from './presentLabels';

function targets() {
  const states: AssemblyState[] = [];
  const reactor = {
    build: vi.fn(async (state: AssemblyState) => void states.push(state)),
    setState: vi.fn((state: AssemblyState) => void states.push(state)),
    views: { frame: vi.fn() },
  };
  const scene = {
    reactor,
    labelVisibility: { setWanted: vi.fn() },
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
  };
  return { scene: scene as unknown as SceneTargets, reactor, states };
}

describe('fusion reactor bindings', () => {
  it('pushes every change in alternating buffers and the machine before the camera', async () => {
    const store = createFusionStore();
    const { scene, reactor, states } = targets();
    const unbind = await bindStore(store, scene);
    expect(reactor.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['hall', false]);
    store.getState().setPhase(9);
    const [last, before] = states.slice(-2).reverse();
    expect(last).not.toBe(before);
    expect(last.phase).toBe(9);
    reactor.views.frame.mockImplementation(() => expect(states.at(-1)?.machine).toBe('half'));
    store.getState().applyPreset('slip');
    expect(reactor.views.frame.mock.lastCall?.slice(0, 2)).toEqual(['section', true]);
    unbind();
    const { length } = states;
    store.getState().setPhase(2);
    expect(states).toHaveLength(length);
  });

  it('labels only what the picture shows, and nothing while the machine opens', async () => {
    const store = createFusionStore();
    const { scene, states } = targets();
    await bindStore(store, scene);
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    const wanted = new Set(['magnets', 'plasma', 'solenoid']);
    labels.setWanted(wanted, wanted);
    const shown = () => [...(policy.setWanted.mock.lastCall?.[0] ?? [])];
    labels.refresh(states.at(-1) ?? null, true);
    expect(shown()).toEqual([]);
    labels.refresh(states.at(-1) ?? null, false);
    expect(shown()).toEqual(['magnets', 'solenoid']);
    store.getState().setPhase(6);
    labels.refresh(states.at(-1) ?? null, false);
    expect(shown()).toEqual(['magnets', 'solenoid', 'plasma']);
  });

  it('swaps the pair for the two products of a reaction', async () => {
    const store = createFusionStore();
    const { scene, states } = targets();
    await bindStore(store, scene);
    store.getState().applyPreset('leak');
    expect(partsInPicture(states.at(-1) as AssemblyState)).toContain('ion');
    store.getState().setTwist(0.5);
    store.getState().setPhase(20);
    expect(partsInPicture(states.at(-1) as AssemblyState)).toEqual(
      expect.arrayContaining(['ion', 'electron']),
    );
    store.getState().applyPreset('meeting');
    store.getState().setPhase(20);
    const parts = partsInPicture(states.at(-1) as AssemblyState);
    expect(parts).toContain('helium');
    expect(parts).not.toContain('ion');
  });
});
