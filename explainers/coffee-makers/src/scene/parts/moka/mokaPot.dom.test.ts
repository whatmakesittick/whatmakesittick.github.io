import { InstancedMesh, Mesh, Points } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import { MOKA_PART_IDS } from '../../../ids';
import type { AssemblyState } from '../../../ids';
import { posesAt } from '../../../model/brew';
import { buildMoka } from './mokaPot';

const TRIANGLE_BUDGET = 25_000;
const DRAW_CALL_BUDGET = 33;
const MATRIX_SIZE = 16;
const PHASES = [0, 120, 240, 470, 600, 860, 900, 999];

function stateAt(phase: number, cutaway = true): AssemblyState {
  return { phase, machine: 'moka', view: { cutaway, labels: true }, ...posesAt(phase) };
}

function build() {
  return runNow(
    buildMoka({
      materials: new MaterialLibrary(),
      textures: createSceneTextures(),
      tracker: new ResourceTracker(),
    }),
  );
}

function drawn(moka: ReturnType<typeof build>): Object3D[] {
  const objects: Object3D[] = [];
  moka.root.traverseVisible((object) => {
    if (object instanceof Mesh || object instanceof Points) objects.push(object);
  });
  return objects;
}

function triangles(object: Object3D): number {
  if (!(object instanceof Mesh)) return 0;
  const index = object.geometry.getIndex();
  const count = (index ? index.count : object.geometry.getAttribute('position').count) / 3;
  return object instanceof InstancedMesh ? count * object.count : count;
}

function instanceSnapshot(moka: ReturnType<typeof build>): number[] {
  return drawn(moka)
    .filter((object) => object instanceof InstancedMesh)
    .flatMap((object) => {
      const { count, instanceMatrix } = object as InstancedMesh;
      return [count, ...instanceMatrix.array.slice(0, count * MATRIX_SIZE)];
    });
}

describe('moka pot', () => {
  it('anchors every moka part', () => {
    const moka = build();
    MOKA_PART_IDS.forEach((part) => expect(moka.anchors.has(part)).toBe(true));
  });

  it('stays inside the triangle and draw call budget at every phase', () => {
    const moka = build();
    PHASES.forEach((phase) => {
      moka.setState(stateAt(phase));
      const objects = drawn(moka);
      const total = objects.reduce((sum, object) => sum + triangles(object), 0);
      expect(total).toBeLessThan(TRIANGLE_BUDGET);
      expect(objects.length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
    });
  });

  it('gives the same frame for the same phase', () => {
    const moka = build();
    moka.setState(stateAt(900));
    const first = instanceSnapshot(moka);
    moka.setState(stateAt(240));
    moka.setState(stateAt(900));
    expect(instanceSnapshot(moka)).toEqual(first);
  });
});
