import { BufferAttribute, BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';

const AXES = 3;
const NEAREST = 2;

export const SEA_EDGE = 2900;

export function seaGrid(rings: number, sectors: number): BufferGeometry {
  const positions = new Float32Array((rings + 1) * (sectors + 1) * AXES);
  const triangles: number[] = [];
  const row = sectors + 1;
  for (let ring = 0; ring <= rings; ring += 1) {
    const radius = ring === 0 ? 0 : NEAREST * (SEA_EDGE / NEAREST) ** ((ring - 1) / (rings - 1));
    for (let sector = 0; sector <= sectors; sector += 1) {
      const around = (sector / sectors) * FULL_TURN;
      const at = ring * row + sector;
      positions.set([radius * Math.cos(around), 0, radius * Math.sin(around)], at * AXES);
      if (ring === rings || sector === sectors) continue;
      if (ring > 0) triangles.push(at, at + 1, at + row);
      triangles.push(at + 1, at + row + 1, at + row);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setIndex(triangles);
  return geometry;
}
