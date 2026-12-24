import { BufferAttribute, IcosahedronGeometry } from 'three';

export function pellet(detail: number): IcosahedronGeometry {
  const geometry = new IcosahedronGeometry(1, detail);
  const position = geometry.getAttribute('position');
  geometry.setAttribute('normal', position.clone());
  geometry.setAttribute('beside', new BufferAttribute(new Float32Array(position.count * 4), 4));
  return geometry;
}
