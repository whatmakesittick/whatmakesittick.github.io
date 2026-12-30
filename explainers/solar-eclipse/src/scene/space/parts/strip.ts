import { BufferAttribute, BufferGeometry } from 'three';

export function geometryOf(
  attributes: Readonly<Record<string, readonly [width: number, values: ArrayLike<number>]>>,
  index: number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  Object.entries(attributes).forEach(([name, [width, values]]) => {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), width));
  });
  geometry.setIndex(index);
  return geometry;
}

export function stripIndex(steps: number): number[] {
  return Array.from({ length: steps - 1 }, (_, at) =>
    [0, 1, 2, 1, 3, 2].map((corner) => at * 2 + corner),
  ).flat();
}
