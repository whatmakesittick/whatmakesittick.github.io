import { BufferAttribute, BufferGeometry } from 'three';

const SHARED = ['position', 'normal'] as const;

export function merged(shapes: readonly BufferGeometry[]): BufferGeometry {
  const flat = shapes.map((shape) => (shape.index ? shape.toNonIndexed() : shape));
  const whole = new BufferGeometry();
  SHARED.forEach((name) => {
    const values = flat.flatMap((shape) => Array.from(shape.getAttribute(name).array));
    whole.setAttribute(name, new BufferAttribute(new Float32Array(values), 3));
  });
  return whole;
}
