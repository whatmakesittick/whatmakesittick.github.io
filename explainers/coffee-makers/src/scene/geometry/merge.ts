import { BufferGeometry, Float32BufferAttribute } from 'three';

const REQUIRED = ['position', 'normal'] as const;

function indicesOf(geometry: BufferGeometry): ArrayLike<number> {
  const index = geometry.getIndex();
  if (index) return index.array;
  return Array.from({ length: geometry.getAttribute('position').count }, (_, at) => at);
}

function sharedAttributes(geometries: readonly BufferGeometry[]): string[] {
  const names = Object.keys(geometries[0].attributes);
  return names.filter(
    (name) =>
      REQUIRED.includes(name as (typeof REQUIRED)[number]) ||
      geometries.every((geometry) => geometry.getAttribute(name)),
  );
}

export function mergeGeometries(geometries: readonly BufferGeometry[]): BufferGeometry {
  const merged = new BufferGeometry();
  sharedAttributes(geometries).forEach((name) => {
    const values: number[] = [];
    let size = 1;
    geometries.forEach((geometry) => {
      const attribute = geometry.getAttribute(name);
      size = attribute.itemSize;
      for (let at = 0; at < attribute.count; at += 1) {
        for (let axis = 0; axis < size; axis += 1) values.push(attribute.getComponent(at, axis));
      }
    });
    merged.setAttribute(name, new Float32BufferAttribute(values, size));
  });
  const indices: number[] = [];
  let offset = 0;
  geometries.forEach((geometry) => {
    const source = indicesOf(geometry);
    for (let at = 0; at < source.length; at += 1) indices.push(source[at] + offset);
    offset += geometry.getAttribute('position').count;
  });
  merged.setIndex(indices);
  merged.computeBoundingSphere();
  return merged;
}
