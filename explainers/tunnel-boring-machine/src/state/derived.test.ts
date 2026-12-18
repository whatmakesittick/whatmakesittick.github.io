import { describe, expect, it } from 'vitest';
import { WORKING_SHARE, runAt } from '../model';
import { createAssemblyState, createLiveReader, writeAssemblyState } from './derived';
import type { AssemblySource } from './derived';
import { DEFAULT_VIEW } from './presets';

const SOURCE: AssemblySource = {
  phase: 20,
  playing: true,
  view: { ...DEFAULT_VIEW },
  preset: 'cutterhead',
  soil: 'sand',
  supportShare: WORKING_SHARE,
};

describe('tunnel boring machine derived state', () => {
  it('reads the run once per phase, soil and support share', () => {
    const read = createLiveReader();
    const first = read(SOURCE);
    expect(read({ ...SOURCE })).toBe(first);
    expect(first).toEqual(runAt(SOURCE.phase, SOURCE.soil, SOURCE.supportShare));
    expect(read({ ...SOURCE, phase: 21 })).not.toBe(first);
    expect(read({ ...SOURCE, soil: 'clay' }).faceSoil).toBe('clay');
    expect(read({ ...SOURCE, supportShare: 1 }).pressure.share).toBe(1);
  });

  it('writes the run, the cut of the camera, the soil and a copy of the view', () => {
    const state = createAssemblyState(SOURCE);
    expect(state.cut).toBe('face');
    const next = writeAssemblyState(state, {
      ...SOURCE,
      phase: 120,
      playing: false,
      preset: 'shaftTop',
      soil: 'silt',
      view: { ...DEFAULT_VIEW, flow: true },
    });
    expect(next).toBe(state);
    expect(next).toMatchObject({ phase: 120, playing: false, cut: 'none', soil: 'silt' });
    expect(next.run.phase).toBe('breakthrough');
    expect(next.view.flow).toBe(true);
    expect(SOURCE.view.flow).toBe(false);
  });
});
