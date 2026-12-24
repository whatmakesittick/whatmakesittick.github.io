import { describe, expect, it, vi } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { PresetId } from '../ids';
import { isFlat } from '../model/packing';
import { PRESETS, createAssemblyState, createFireworkStore, viewOf } from '../state';
import type { FireworkStoreState } from '../state';
import { PresentLabels, partsInPicture } from './presentLabels';
import type { Picture } from './presentLabels';

function stateAt(
  preset: PresetId,
  phase: number,
  changes: Partial<FireworkStoreState> = {},
): Picture {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  store.setState({ phase, ...changes });
  const state = store.getState();
  return { view: viewOf(state), state: createAssemblyState(state), shape: 'tall' };
}

function wanted(preset: PresetId, picture: Picture) {
  return partsInPicture(picture).filter((id) => PRESETS[preset].labels.includes(id));
}

function labelled(preset: PresetId, phase: number, changes?: Partial<FireworkStoreState>) {
  return wanted(preset, stateAt(preset, phase, changes));
}

describe('firework labels', () => {
  it('names every layer the cut shows, and none on a closed shell', () => {
    expect(labelled('box', 3)).toEqual(['casing', 'stars', 'burstCharge', 'fuse']);
    expect(labelled('box', 3, { view: { cut: false, tint: false, labels: true } })).toEqual([]);
    expect(labelled('pattern', 18)).toEqual(['casing', 'stars', 'burstCharge', 'sheet']);
    PACKING_IDS.forEach((packing) => {
      expect(labelled('pattern', 18, { packing }).includes('sheet')).toBe(isFlat(packing));
    });
    expect(labelled('fuse', 15.5)).toEqual(['stars', 'innerStars', 'burstCharge', 'fuse', 'ember']);
  });

  it('leaves out in a wide area what has no room beside the shell or the star', () => {
    const wide = (preset: PresetId, phase: number, changes?: Partial<FireworkStoreState>) =>
      wanted(preset, { ...stateAt(preset, phase, changes), shape: 'wide' });
    expect(wide('pattern', 18)).toEqual(['stars', 'burstCharge', 'sheet']);
    expect(wide('fuse', 15.5)).toEqual(labelled('fuse', 15.5));
    expect(wide('star', 22)).toEqual(['secondColour', 'burnFront']);
    expect(wide('star', 35)).toEqual(['secondColour']);
    expect(wide('box', 3)).toEqual(labelled('box', 3));
  });

  it('swaps the lift charge for the gas', () => {
    expect(labelled('launch', 6.1)).toEqual(['shell', 'tube', 'liftCharge']);
    expect(labelled('launch', 8)).toEqual(['shell', 'tube', 'gas']);
    expect(labelled('launch', 15)).toEqual(['shell']);
    expect(labelled('launch', 25)).toEqual([]);
  });

  it('follows one star of the burst and its trail', () => {
    expect(labelled('round', 18.5)).toEqual(['shell']);
    expect(labelled('round', 19.8)).toEqual([]);
    expect(labelled('round', 21)).toEqual(['stars']);
    expect(labelled('round', 25)).toEqual(['stars', 'trail']);
    expect(labelled('round', 32)).toEqual(['stars']);
    expect(labelled('round', 25, { air: 'off' })).toEqual(['stars']);
  });

  it('names only the burst while the card shows the shell of the last chapter', () => {
    PACKING_IDS.forEach((packing) => {
      expect(labelled('pattern', 25, { packing })).toEqual(['stars']);
      expect(partsInPicture(stateAt('pattern', 25, { packing }))).toEqual(['stars', 'trail']);
    });
  });

  it('drops the first colour once the star has burnt through it', () => {
    expect(labelled('star', 22)).toEqual(['stars', 'firstColour', 'secondColour', 'burnFront']);
    expect(labelled('star', 29)).toEqual(['stars', 'secondColour', 'burnFront']);
    expect(labelled('star', 35)).toEqual(['stars', 'secondColour']);
  });

  it('shows no label behind the curtain', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    const named = new Set<string>(PRESETS.box.labels);
    const shown = () => [...(policy.setWanted.mock.lastCall?.[0] ?? [])];
    labels.setWanted(named, named);
    labels.refresh({ ...stateAt('box', 3), closed: 0 });
    expect(shown()).toContain('casing');
    labels.refresh({ ...stateAt('box', 3), closed: 0.4 });
    expect(shown()).toEqual([]);
    labels.refresh(null);
    expect(shown()).toEqual([]);
  });
});
