import { describe, expect, it } from 'vitest';
import { MOMENTS } from '../model';
import { depthAt } from '../model/profile';
import { realSeconds } from '../model/timeMap';
import { WHALE_TIMELINE } from '../timeline';
import { PRESETS } from './presets';
import { createWhaleStore } from './store';

describe('whale store', () => {
  it('opens on the last breaths', () => {
    expect(createWhaleStore().getState()).toMatchObject({
      preset: 'breath',
      phase: PRESETS.breath.startAt,
      playing: true,
      speed: 1,
      body: 'skin',
      oxygenFor: 'whale',
      probeDepthM: null,
      noseStep: null,
      echoRangeM: 100,
      depthMark: null,
      view: { labels: true, pulses: false, sound: false, music: true },
    });
  });

  it('loops past the end of the cycle', () => {
    const store = createWhaleStore({ phase: 990 });
    store.getState().setPhase(1010);
    expect(store.getState().phase).toBe(10);
  });

  it('snaps the sliders to their steps', () => {
    const store = createWhaleStore();
    store.getState().setProbeDepth(150);
    store.getState().setEchoRange(12.4);
    expect(store.getState()).toMatchObject({ probeDepthM: 100, echoRangeM: 12 });
  });

  it('resets the chapter controls on a chapter change and keeps labels and sound', () => {
    const store = createWhaleStore();
    const state = () => store.getState();
    state().setOxygenFor('human');
    state().setProbeDepth(40);
    state().setDepthMark('tower');
    state().toggleView('sound');
    state().applyPreset('nose');
    expect(state()).toMatchObject({
      oxygenFor: 'whale',
      probeDepthM: null,
      depthMark: null,
      noseStep: 'lips',
      body: 'organs',
    });
    expect(state().view).toMatchObject({ sound: true, pulses: true });
    state().applyPreset('hunt');
    expect(state()).toMatchObject({ noseStep: null, body: 'skin' });
  });

  it('seeks to the depth mark', () => {
    const store = createWhaleStore();
    store.getState().setDepthMark('freediver');
    expect(depthAt(realSeconds(store.getState().phase))).toBeCloseTo(253, 0);
    expect(store.getState().playing).toBe(true);
    expect(store.getState().phase).toBeGreaterThan(MOMENTS.flukeUp);
  });

  it('releases the depth mark when the dive moves away from it', () => {
    const store = createWhaleStore();
    store.getState().setDepthMark('tower');
    expect(store.getState().depthMark).toBe('tower');
    store.getState().setPhase(store.getState().phase + 1);
    expect(store.getState().depthMark).toBe('tower');
    store.getState().setPhase(store.getState().phase + 20);
    expect(store.getState().depthMark).toBeNull();
  });

  it('uses the shared timeline', () => {
    expect(WHALE_TIMELINE.cycle).toBe(1000);
    expect(WHALE_TIMELINE.phases.map((phase) => phase.id)).toEqual([
      'breathe',
      'descend',
      'hunt',
      'ascend',
    ]);
  });
});
