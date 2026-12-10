import { InstancedMesh, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import { DRIP_PART_IDS } from '../../../ids';
import type { AssemblyState } from '../../../ids';
import { posesAt } from '../../../model/brew';
import { buildDrip } from './dripMachine';

const TRIANGLE_BUDGET = 25_000;
const DRAW_CALL_BUDGET = 31;
const PHASES = [0, 120, 240, 470, 600, 860, 900, 999];
const MATRIX_SIZE = 16;

function stateAt(phase: number, cutaway = true): AssemblyState {
  return { phase, machine: 'drip', view: { cutaway, labels: true }, ...posesAt(phase) };
}

function build() {
  return runNow(
    buildDrip({
      materials: new MaterialLibrary(),
      textures: createSceneTextures(),
      tracker: new ResourceTracker(),
    }),
  );
}

function shownMeshes(drip: ReturnType<typeof build>): Mesh[] {
  const meshes: Mesh[] = [];
  drip.root.traverseVisible((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}

function triangles(mesh: Mesh): number {
  const index = mesh.geometry.getIndex();
  const count = (index ? index.count : mesh.geometry.getAttribute('position').count) / 3;
  return mesh instanceof InstancedMesh ? count * mesh.count : count;
}

describe('drip machine', () => {
  it('anchors every drip part', () => {
    const drip = build();
    DRIP_PART_IDS.forEach((part) => expect(drip.anchors.has(part)).toBe(true));
  });

  it('stays inside the triangle and draw call budget at every phase', () => {
    const drip = build();
    PHASES.forEach((phase) => {
      drip.setState(stateAt(phase));
      const meshes = shownMeshes(drip);
      const total = meshes.reduce((sum, mesh) => sum + triangles(mesh), 0);
      expect(total).toBeLessThan(TRIANGLE_BUDGET);
      expect(meshes.length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
    });
  });

  it('swaps half and full liquids with the cut', () => {
    const drip = build();
    drip.setState(stateAt(600));
    const open = shownMeshes(drip).length;
    drip.setSection(false);
    expect(shownMeshes(drip).length).toBe(open);
    drip.setSection(true);
    expect(shownMeshes(drip).length).toBe(open);
  });

  it('gives the same frame for the same phase', () => {
    const drip = build();
    const snapshot = () =>
      shownMeshes(drip)
        .filter((mesh) => mesh instanceof InstancedMesh)
        .flatMap((mesh) => {
          const instances = mesh as InstancedMesh;
          return [...instances.instanceMatrix.array.slice(0, instances.count * MATRIX_SIZE)];
        });
    drip.setState(stateAt(600));
    const first = snapshot();
    drip.setState(stateAt(240));
    drip.setState(stateAt(600));
    expect(snapshot()).toEqual(first);
  });
});
