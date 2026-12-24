import type { BufferGeometry } from 'three';
import { shaped } from './attributes';

export function merged(shapes: readonly BufferGeometry[]): BufferGeometry {
  const flat = shapes.map((shape) => (shape.index ? shape.toNonIndexed() : shape));
  const joined = (name: string) =>
    flat.flatMap((shape) => Array.from(shape.getAttribute(name).array));
  return shaped({ position: [joined('position'), 3], normal: [joined('normal'), 3] });
}
