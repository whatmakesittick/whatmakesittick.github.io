import { BoxGeometry, Color, InstancedMesh, Matrix4, Mesh } from 'three';
import type { BufferGeometry, Group, Material, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FinishName } from '../finishes';
import type { PlasmaLight } from './plasmaLight';

export type PartName =
  'magnets' | 'solenoid' | 'ringCoils' | 'vessel' | 'ports' | 'wall' | 'cryostat' | 'hall';

export interface Kit {
  readonly light: PlasmaLight;
  finish(part: PartName, name: FinishName): MeshStandardMaterial;
}

export function ink(color: string): Color {
  return new Color(color).convertLinearToSRGB();
}

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const plain = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const geometry = mergeGeometries(plain);
  parts.forEach((part) => part.dispose());
  plain.forEach((part) => part.dispose());
  return geometry;
}

export function add(group: Group, geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  group.add(mesh);
  return mesh;
}

export function repeat(
  group: Group,
  geometry: BufferGeometry,
  material: Material,
  places: readonly Matrix4[],
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, places.length);
  places.forEach((place, index) => mesh.setMatrixAt(index, place));
  group.add(mesh);
  return mesh;
}

export const turned = (phi: number) => new Matrix4().makeRotationY(phi - Math.PI / 2);

export function slab(
  r: readonly [number, number],
  y: readonly [number, number],
  z: readonly [number, number],
): BufferGeometry {
  const geometry = new BoxGeometry(r[1] - r[0], y[1] - y[0], z[1] - z[0]);
  return geometry.translate((r[0] + r[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
}
