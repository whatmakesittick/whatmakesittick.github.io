import { BufferAttribute, BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';

const AXES = 3;

export interface GlobeGrid {
  readonly rings: number;
  readonly sectors: number;
  readonly crowding: number;
}

export function globeGrid(radius: number, { rings, sectors, crowding }: GlobeGrid): BufferGeometry {
  const positions = new Float32Array((rings + 1) * (sectors + 1) * AXES);
  const triangles: number[] = [];
  const row = sectors + 1;
  for (let ring = 0; ring <= rings; ring += 1) {
    const fromTop = Math.PI * (ring / rings) ** crowding;
    for (let sector = 0; sector <= sectors; sector += 1) {
      const around = (sector / sectors) * FULL_TURN;
      const at = ring * row + sector;
      positions[at * AXES] = radius * Math.sin(fromTop) * Math.cos(around);
      positions[at * AXES + 1] = radius * Math.cos(fromTop);
      positions[at * AXES + 2] = radius * Math.sin(fromTop) * Math.sin(around);
      if (ring === rings || sector === sectors) continue;
      if (ring > 0) triangles.push(at, at + 1, at + row);
      if (ring < rings - 1) triangles.push(at + 1, at + row + 1, at + row);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setIndex(triangles);
  return geometry;
}
