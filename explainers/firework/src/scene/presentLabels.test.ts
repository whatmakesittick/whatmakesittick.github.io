import { describe, expect, it, vi } from 'vitest';
import type { PresetId } from '../ids';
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
    expect(labelled('pattern', 25)).toEqual(['casing', 'stars', 'burstCharge', 'sheet']);
    expect(labelled('pattern', 25, { packing: 'ring' })).not.toContain('sheet');
    expect(labelled('fuse', 15.5)).toEqual(['stars', 'innerStars', 'burstCharge', 'fuse', 'ember']);
  });

  it('leaves the case unnamed beside the burst, where its label would cover the heart', () => {
    const picture = stateAt('pattern', 25);
    expect(wanted('pattern', { ...picture, shape: 'wide' })).toEqual([
      'stars',
      'burstCharge',
      'sheet',
    ]);
    expect(wanted('box', { ...stateAt('box', 3), shape: 'wide' })).toContain('casing');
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
