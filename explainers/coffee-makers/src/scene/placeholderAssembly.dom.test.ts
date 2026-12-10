import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, MachineId } from '../ids';
import { posesAt } from '../model/brew';
import { createAssembly } from './assembly';

const CAMERA = new Vector3(0, 0.4, 1.5);

function stateAt(phase: number, machine: MachineId = 'moka'): AssemblyState {
  return { phase, machine, view: { cutaway: true, labels: true }, ...posesAt(phase) };
}

function build(phase = 0) {
  return runNow(
    createAssembly(
      { materials: new MaterialLibrary(), textures: createSceneTextures() },
      stateAt(phase),
    ),
  );
}

function visibleMeshes(assembly: ReturnType<typeof build>): number {
  let count = 0;
  assembly.root.traverse((object) => {
    if (object instanceof Mesh && object.visible) count += 1;
  });
  return count;
}

describe('placeholder assembly', () => {
  it('has an anchor for every part and every region', () => {
    const assembly = build();
    PART_IDS.forEach((id) => expect(assembly.labelAnchors().has(id)).toBe(true));
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
    assembly.dispose();
  });

  it('shows coffee only once it has been made', () => {
    const assembly = build(0);
    const empty = visibleMeshes(assembly);
    assembly.setState(stateAt(800));
    expect(visibleMeshes(assembly)).toBeGreaterThan(empty);
    assembly.dispose();
  });

  it('never moves on its own', () => {
    const assembly = build(500);
    expect(assembly.update(0.1, CAMERA)).toBe(false);
    assembly.dispose();
  });
});
