import { describe, expect, it } from 'vitest';
import { deriveAssemblyState } from './assemblyState';

const VIEW = { labels: true, pulses: false, sound: false, music: false };
const BASE = {
  playing: false,
  body: 'skin',
  view: VIEW,
  probeDepthM: null,
  noseStep: null,
} as const;

describe('deriveAssemblyState', () => {
  it('follows the dive when no probe is set', () => {
    const state = deriveAssemblyState({ ...BASE, phase: 300 });
    expect(state.lungDepthM).toBe(state.dive.depthM);
    expect(state.lungShare).toBeLessThan(0.05);
    expect(state.ribFold).toBe(1);
    expect(state.daylight).toBeGreaterThan(0);
    expect(state.chase).toBe(state.dive.chase);
  });

  it('squeezes the lungs at the probe depth instead of the dive depth', () => {
    const state = deriveAssemblyState({ ...BASE, phase: 50, probeDepthM: 10 });
    expect(state.lungShare).toBeCloseTo(0.5, 2);
    expect(state.ribFold).toBe(0);
    expect(state.dive.depthM).toBe(0);
  });

  it('passes the chapter fields through', () => {
    const state = deriveAssemblyState({
      ...BASE,
      phase: 500,
      body: 'organs',
      noseStep: 'forward',
    });
    expect(state.body).toBe('organs');
    expect(state.noseStep).toBe('forward');
  });
});
