import { InstancedMesh, Mesh, Points } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import { ESPRESSO_PART_IDS } from '../../../ids';
import type { AssemblyState } from '../../../ids';
import { posesAt } from '../../../model/brew';
import { buildEspresso } from './espressoMachine';

const TRIANGLE_BUDGET = 28_000;
const DRAW_BUDGET = 37;

function stateAt(phase: number): AssemblyState {
  return { phase, machine: 'espresso', view: { cutaway: true, labels: true }, ...posesAt(phase) };
}

function build() {
  const context = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    tracker: new ResourceTracker(),
  };
  return runNow(buildEspresso(context));
}

function isShown(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

function drawn(root: Object3D) {
  let meshes = 0;
  let triangles = 0;
  root.traverse((object) => {
    if (object instanceof Points && isShown(object)) meshes += 1;
    if (!(object instanceof Mesh) || !isShown(object)) return;
    const index = object.geometry.getIndex();
    const vertices = index ? index.count : object.geometry.getAttribute('position').count;
    const copies = object instanceof InstancedMesh ? object.count : 1;
    meshes += 1;
    triangles += (vertices / 3) * copies;
  });
  return { meshes, triangles };
}

describe('espresso machine', () => {
  it('anchors every espresso part', () => {
    const machine = build();
    expect([...machine.anchors.keys()].sort()).toEqual([...ESPRESSO_PART_IDS].sort());
  });

  it.each([0, 100, 300, 600, 900])('stays inside the draw budget at phase %i', (phase) => {
    const machine = build();
    machine.setState(stateAt(phase));
    machine.setSection(true);
    const { meshes, triangles } = drawn(machine.root);
    expect(triangles).toBeLessThan(TRIANGLE_BUDGET);
    expect(meshes).toBeLessThanOrEqual(DRAW_BUDGET);
  });
});
