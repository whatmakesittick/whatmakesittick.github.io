import { BufferAttribute, BufferGeometry } from 'three';

type Values = readonly [values: ArrayLike<number>, size: number];

export function shaped(
  attributes: Readonly<Record<string, Values>>,
  faces?: number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  Object.entries(attributes).forEach(([name, [values, size]]) =>
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size)),
  );
  if (faces) geometry.setIndex(faces);
  return geometry;
}

export function ribbonFaces(steps: number, first = 0): number[] {
  return Array.from({ length: steps }, (_, step) => {
    const at = first + step * 2;
    return [at, at + 1, at + 2, at + 1, at + 3, at + 2];
  }).flat();
}
