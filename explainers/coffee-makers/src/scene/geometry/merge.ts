import { BufferGeometry, Float32BufferAttribute } from 'three';

const KEPT_ATTRIBUTES = ['position', 'normal'] as const;

function indicesOf(geometry: BufferGeometry): ArrayLike<number> {
  const index = geometry.getIndex();
  if (index) return index.array;
  return Array.from({ length: geometry.getAttribute('position').count }, (_, at) => at);
}

export function mergeGeometries(geometries: readonly BufferGeometry[]): BufferGeometry {
  const merged = new BufferGeometry();
  const indices: number[] = [];
  let offset = 0;
  KEPT_ATTRIBUTES.forEach((name) => {
    const values: number[] = [];
    geometries.forEach((geometry) => {
      const attribute = geometry.getAttribute(name);
      for (let at = 0; at < attribute.count; at += 1) {
        values.push(attribute.getX(at), attribute.getY(at), attribute.getZ(at));
      }
    });
    merged.setAttribute(name, new Float32BufferAttribute(values, 3));
  });
  geometries.forEach((geometry) => {
    const source = indicesOf(geometry);
    for (let at = 0; at < source.length; at += 1) indices.push(source[at] + offset);
    offset += geometry.getAttribute('position').count;
  });
  merged.setIndex(indices);
  merged.computeBoundingSphere();
  return merged;
}
