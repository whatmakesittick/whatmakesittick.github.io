import { describe, expect, it } from 'vitest';
import { shotAt } from '../model/shot';
import {
  createAssemblyState,
  createShotReader,
  hasPlasma,
  neverForms,
  plasmaCurrent,
  sliderPosition,
  writeAssemblyState,
} from './derived';
import { createFusionStore } from './store';

const CLEAN = { twist: null, ending: 'clean' } as const;

describe('fusion reactor derived state', () => {
  it('reads the shot once per phase and choice', () => {
    const read = createShotReader();
    const first = read({ phase: 20, ...CLEAN });
    expect(read({ phase: 20, ...CLEAN })).toBe(first);
    expect(read({ phase: 20, twist: 0, ending: 'clean' })).not.toBe(first);
    expect(first).toEqual(shotAt(20, CLEAN));
  });

  it('puts the slider where the picture is until the reader moves it', () => {
    expect(sliderPosition({ phase: 0, ...CLEAN })).toBe(0);
    expect(sliderPosition({ phase: 20, ...CLEAN })).toBeCloseTo(0.5);
    expect(sliderPosition({ phase: 20, twist: 0.12, ending: 'clean' })).toBe(0.12);
  });

  it('tells a shot without a plasma from one that never forms', () => {
    expect(hasPlasma(shotAt(3, CLEAN))).toBe(false);
    expect(hasPlasma(shotAt(20, CLEAN))).toBe(true);
    expect(neverForms({ twist: 0 }, shotAt(20, { twist: 0, ending: 'clean' }))).toBe(true);
    expect(neverForms({ twist: null }, shotAt(1, CLEAN))).toBe(false);
  });

  it('reads no current once the plasma is gone', () => {
    const gone = shotAt(35.5, CLEAN);
    expect(gone.current).toBeGreaterThan(0);
    expect(hasPlasma(gone)).toBe(false);
    expect(plasmaCurrent(gone)).toBe(0);
    expect(plasmaCurrent(shotAt(20, CLEAN))).toBe(shotAt(20, CLEAN).current);
  });

  it('writes into the buffer and copies the view', () => {
    const store = createFusionStore();
    const buffer = createAssemblyState(store.getState());
    const { view } = buffer;
    store.getState().applyPreset('meeting');
    expect(writeAssemblyState(buffer, store.getState())).toBe(buffer);
    expect(buffer.view).toBe(view);
    expect(buffer).toMatchObject({ phase: 19, machine: 'half' });
    expect(buffer.view).toEqual(store.getState().view);
    expect(buffer.reaction.strength).toBeGreaterThan(0);
  });
});
