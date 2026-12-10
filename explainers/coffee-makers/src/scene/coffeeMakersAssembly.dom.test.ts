import { InstancedMesh, Mesh, Vector3 } from 'three';
import type { Material } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, MachineId } from '../ids';
import { posesAt } from '../model/brew';
import { createCoffeeMakersAssembly } from './coffeeMakersAssembly';
import { isCutMaterial } from './parts/cut';

const CAMERA = new Vector3(0, 0.4, 1.5);
const FRAME_SECONDS = 1 / 60;
const EASE_FRAMES = 120;

function stateAt(phase: number, cutaway = true, machine: MachineId = 'moka'): AssemblyState {
  return { phase, machine, view: { cutaway, labels: true }, ...posesAt(phase) };
}

function build(phase = 0, cutaway = true) {
  return runNow(
    createCoffeeMakersAssembly(
      { materials: new MaterialLibrary(), textures: createSceneTextures() },
      stateAt(phase, cutaway),
    ),
  );
}

type Built = ReturnType<typeof build>;

function instanceSnapshot(assembly: Built): number[] {
  const values: number[] = [];
  assembly.root.traverse((object) => {
    if (object instanceof InstancedMesh) {
      values.push(object.count, ...object.instanceMatrix.array.slice(0, object.count * 16));
    }
  });
  return values;
}

function cutMeshCount(assembly: Built): number {
  let count = 0;
  assembly.root.traverse((object) => {
    if (object instanceof Mesh && isCutMaterial(object.material as Material)) count += 1;
  });
  return count;
}

function easeFrames(assembly: Built): number {
  let frames = 0;
  while (assembly.update(FRAME_SECONDS, CAMERA) && frames < EASE_FRAMES) frames += 1;
  return frames;
}

describe('coffee makers assembly', () => {
  it('has an anchor for every part and a box for every region', () => {
    const assembly = build();
    PART_IDS.forEach((id) => expect(assembly.labelAnchors().has(id)).toBe(true));
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
    assembly.dispose();
  });

  it('cuts the machine shells through a shader', () => {
    const assembly = build();
    expect(cutMeshCount(assembly)).toBeGreaterThan(0);
    assembly.dispose();
  });

  it('eases only while the cut opens or closes', () => {
    const assembly = build(500);
    expect(assembly.update(FRAME_SECONDS, CAMERA)).toBe(false);
    assembly.setState(stateAt(500, false));
    expect(easeFrames(assembly)).toBeGreaterThan(0);
    expect(assembly.update(FRAME_SECONDS, CAMERA)).toBe(false);
    assembly.dispose();
  });

  it('draws the same frame for the same phase', () => {
    const assembly = build(900);
    const first = instanceSnapshot(assembly);
    assembly.setState(stateAt(300));
    assembly.setState(stateAt(900));
    expect(instanceSnapshot(assembly)).toEqual(first);
    assembly.dispose();
  });

  it('removes itself on dispose', () => {
    const assembly = build();
    assembly.dispose();
    expect(assembly.root.parent).toBeNull();
  });
});
