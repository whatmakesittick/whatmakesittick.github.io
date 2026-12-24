import { describe, expect, it, vi } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { PresetId } from '../ids';
import { isFlat, isLinedWithStars } from '../model/packing';
import { PRESETS, createAssemblyState, createFireworkStore, viewOf } from '../state';
import type { FireworkStoreState } from '../state';
import { PresentLabels, isSmall, partsInPicture } from './presentLabels';
import type { Picture } from './presentLabels';
import { EVERY_STAGE, sizeOf } from './stages.testkit';

function stateAt(
  preset: PresetId,
  phase: number,
  changes: Partial<FireworkStoreState> = {},
): Picture {
  const store = createFireworkStore();
  store.getState().applyPreset(preset);
  store.setState({ phase, ...changes });
  const state = store.getState();
  return { view: viewOf(state), state: createAssemblyState(state), shape: 'tall', small: false };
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

  it('leaves out in a wide area what has no room beside the star', () => {
    const wide = (preset: PresetId, phase: number) =>
      wanted(preset, { ...stateAt(preset, phase), shape: 'wide' });
    expect(wide('star', 22)).toEqual(['secondColour', 'burnFront']);
    expect(wide('star', 35)).toEqual(['secondColour']);
    expect(wide('pattern', 18)).toEqual(labelled('pattern', 18));
    expect(wide('fuse', 15.5)).toEqual(labelled('fuse', 15.5));
    expect(wide('box', 3)).toEqual(labelled('box', 3));
  });

  it('names only the stars and their sheet beside a small pattern', () => {
    const small = (preset: PresetId, phase: number, changes?: Partial<FireworkStoreState>) =>
      wanted(preset, { ...stateAt(preset, phase, changes), small: true });
    PACKING_IDS.forEach((packing) =>
      expect(small('pattern', 18, { packing })).toEqual(
        isFlat(packing) ? ['stars', 'sheet'] : ['stars'],
      ),
    );
    expect(small('pattern', 18, { view: { cut: false, tint: false, labels: true } })).toEqual([
      'shell',
    ]);
    expect(small('box', 3)).toEqual(labelled('box', 3));
  });

  it('lets the name go before the last burst pushes it around a small picture', () => {
    const at = (phase: number, small: boolean) =>
      wanted('pattern', { ...stateAt('pattern', phase), small });
    expect(at(22.7, true)).toEqual(['stars']);
    expect(at(22.9, true)).toEqual([]);
    expect(at(22.9, false)).toEqual(['stars']);
    expect(at(26.1, false)).toEqual(['stars']);
  });

  it('leaves the fuse free of the name of the charge beside a small shell in flight', () => {
    const small = wanted('fuse', { ...stateAt('fuse', 15.5), small: true });
    expect(small).toEqual(['stars', 'innerStars', 'fuse', 'ember']);
  });

  it('leaves the charge unnamed where a full ball of stars surrounds the pattern', () => {
    PACKING_IDS.forEach((packing) =>
      expect(labelled('pattern', 18, { packing }).includes('burstCharge')).toBe(
        !isLinedWithStars(packing),
      ),
    );
    expect(labelled('fuse', 15.5, { packing: 'double' })).toContain('burstCharge');
  });

  it('takes a phone for small, on its side and with the stage expanded too', () => {
    const small = EVERY_STAGE.filter(([, { size }]) => isSmall(size)).map(([name]) => name);
    expect(small).toEqual([
      'a phone',
      'a small phone',
      'a phone in landscape',
      'an expanded phone',
      'an expanded small phone',
      'the narrow page of a host',
    ]);
    expect(isSmall(sizeOf([600, 600], [0, 0]))).toBe(false);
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
