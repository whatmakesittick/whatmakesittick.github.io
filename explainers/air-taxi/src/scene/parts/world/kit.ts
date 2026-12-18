import { CylinderGeometry, ExtrudeGeometry, Mesh, Shape } from 'three';
import type { BufferGeometry, Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from '@core/scene/geometry/box';
import type { PartContext } from '../context';

export type Point3 = readonly [number, number, number];

const STEP = { rise: 0.18, run: 0.28 } as const;
const POST_SIDES = 8;

export function slab([x0, y0, z0]: Point3, [x1, y1, z1]: Point3): BufferGeometry {
  return box({ minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1 });
}

export function post([x, y, z]: Point3, height: number, radius: number): BufferGeometry {
  return new CylinderGeometry(radius, radius, height, POST_SIDES).translate(x, y + height / 2, z);
}

export function stairFlight(rise: number, width: number): BufferGeometry {
  const steps = Math.round(rise / STEP.rise);
  const shape = new Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i < steps; i += 1) {
    shape.lineTo(i * STEP.run, (i + 1) * STEP.rise);
    shape.lineTo((i + 1) * STEP.run, (i + 1) * STEP.rise);
  }
  shape.lineTo(steps * STEP.run, rise - 0.3);
  shape.lineTo(0.3, -0.3);
  return new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(
    0,
    0,
    -width / 2,
  );
}

export function merge(
  context: PartContext,
  parts: BufferGeometry[],
  material: Material,
  name: string,
): Mesh {
  const plain = parts.map((part) => {
    const geometry = part.index ? part.toNonIndexed() : part;
    geometry.deleteAttribute('uv');
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    return geometry;
  });
  const geometry = context.tracker.track(mergeGeometries(plain));
  parts.forEach((part) => part.dispose());
  plain.forEach((part) => part.dispose());
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}
