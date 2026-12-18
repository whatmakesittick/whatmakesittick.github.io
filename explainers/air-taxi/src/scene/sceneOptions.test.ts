import { describe, expect, it } from 'vitest';
import { BoxGeometry, InstancedMesh, Mesh, MeshStandardMaterial, ShaderMaterial } from 'three';
import type { Intersection, Object3D } from 'three';
import { blocksLabels } from './sceneOptions';

function hitOn(object: Object3D, instanceId?: number): Intersection {
  return { object, instanceId, distance: 1, point: object.position } as Intersection;
}

describe('label occlusion filter', () => {
  const box = new BoxGeometry();

  it('lets solid surfaces and placed instances hide labels', () => {
    expect(blocksLabels(hitOn(new Mesh(box, new MeshStandardMaterial())))).toBe(true);
    const city = new InstancedMesh(box, new MeshStandardMaterial(), 2);
    expect(blocksLabels(hitOn(city, 1))).toBe(true);
  });

  it('ignores an instanced shape hit without its instance', () => {
    const city = new InstancedMesh(box, new MeshStandardMaterial(), 2);
    expect(blocksLabels(hitOn(city))).toBe(false);
  });

  it('sees through blurred discs and the open cabin', () => {
    const ghost = new ShaderMaterial({ transparent: true, depthWrite: false });
    expect(blocksLabels(hitOn(new Mesh(box, ghost)))).toBe(false);
  });
});
