import { BufferAttribute, BufferGeometry } from 'three';

const CORNERS = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

export function coveringTriangle(): BufferGeometry {
  return new BufferGeometry().setAttribute('position', new BufferAttribute(CORNERS, 3));
}
