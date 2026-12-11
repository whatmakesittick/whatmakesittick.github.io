import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, StationId } from '../ids';
import { speechAt } from '../model/speech';
import { createAssembly } from './assembly';

function stateAt(station: StationId = 'organ', cutaway = true): AssemblyState {
  const inputs = { phase: 700, note: 48, stops: ['principal8'] as const, blower: true };
  return {
    ...inputs,
    ...speechAt(inputs),
    windMm: 70,
    view: { sound: false, wind: true, cutaway, labels: true },
    station,
    section: false,
  };
}

function build(state = stateAt()) {
  const resources = { materials: new MaterialLibrary(), textures: createSceneTextures() };
  return runNow(createAssembly(resources, state));
}

describe('placeholder assembly', () => {
  it('has an anchor for every part and every region', () => {
    const assembly = build();
    expect([...assembly.labelAnchors().keys()].sort()).toEqual([...PART_IDS].sort());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
    assembly.dispose();
  });

  it('shows the teaching models only at their station', () => {
    const assembly = build();
    const shown = (part: 'jet' | 'openPipe' | 'pallet') =>
      assembly.labelAnchors().get(part)?.parent?.visible;
    expect(shown('jet')).toBe(false);
    expect(shown('openPipe')).toBe(false);
    assembly.setState(stateAt('mouth'));
    expect(shown('jet')).toBe(true);
    assembly.setState(stateAt('bench', false));
    expect(shown('openPipe')).toBe(true);
    expect(shown('pallet')).toBe(false);
    assembly.dispose();
  });
});
