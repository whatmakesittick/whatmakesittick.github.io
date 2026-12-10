import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import { buildRoom } from './room';

const DRAW_CALL_BUDGET = 12;
const TRIANGLE_BUDGET = 8_000;

function meshes(): Mesh[] {
  const root = buildRoom({
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    tracker: new ResourceTracker(),
  });
  const found: Mesh[] = [];
  root.traverseVisible((object) => {
    if (object instanceof Mesh) found.push(object);
  });
  return found;
}

function triangles(mesh: Mesh): number {
  const index = mesh.geometry.getIndex();
  return (index ? index.count : mesh.geometry.getAttribute('position').count) / 3;
}

describe('room', () => {
  it('stays inside its draw call and triangle budgets', () => {
    const found = meshes();
    const total = found.reduce((sum, mesh) => sum + triangles(mesh), 0);
    expect(found.length).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
    expect(total).toBeLessThanOrEqual(TRIANGLE_BUDGET);
  });

  it('draws the contact shadows as two soft layers behind the machines', () => {
    const shadows = meshes().filter((mesh) => mesh.renderOrder < 0);
    expect(shadows).toHaveLength(2);
  });
});
