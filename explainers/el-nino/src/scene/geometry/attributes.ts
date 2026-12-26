import {
  BufferAttribute,
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
} from 'three';

type Values = readonly [values: ArrayLike<number>, size: number];
type Attributes = Readonly<Record<string, Values>>;

export function shaped(attributes: Attributes, faces?: readonly number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  Object.entries(attributes).forEach(([name, [values, size]]) =>
    geometry.setAttribute(name, new BufferAttribute(Float32Array.from(values), size)),
  );
  if (faces) geometry.setIndex([...faces]);
  return geometry;
}

export function gridFaces(columns: number, rows: number, first = 0): number[] {
  const faces: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const at = first + row * (columns + 1) + column;
      const above = at + columns + 1;
      faces.push(at, at + 1, above, at + 1, above + 1, above);
    }
  }
  return faces;
}

export function instancesOf(
  base: BufferGeometry,
  count: number,
  attributes: Attributes,
): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(base.index);
  Object.entries(base.attributes).forEach(([name, attribute]) =>
    geometry.setAttribute(name, attribute),
  );
  Object.entries(attributes).forEach(([name, [values, size]]) =>
    geometry.setAttribute(name, new InstancedBufferAttribute(Float32Array.from(values), size)),
  );
  geometry.instanceCount = count;
  return geometry;
}
