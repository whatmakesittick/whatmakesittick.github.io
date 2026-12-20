import { Mesh, MeshStandardMaterial } from 'three';
import type { Material, Object3D, Texture } from 'three';

function bind(material: Material, environment: Texture): void {
  if (!(material instanceof MeshStandardMaterial) || material.envMap) return;
  material.envMap = environment;
  material.needsUpdate = true;
}

export function bindEnvironment(root: Object3D, environment: Texture | null): void {
  if (!environment) return;
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials: Material[] = Array.isArray(object.material)
      ? object.material
      : [object.material];
    materials.forEach((material) => bind(material, environment));
  });
}
