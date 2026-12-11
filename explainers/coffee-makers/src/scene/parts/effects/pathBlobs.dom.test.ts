import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import { bentPath } from '../../geometry/sweep';
import { showDroplets } from './droplets';
import { PathBlobs } from './pathBlobs';

const RADIUS = 0.0038;
const BORE = 0.004;
const LEG = 0.1;
const SAMPLES = 2000;
const TRIANGLE_CORNERS = 3;

const path = bentPath(
  [
    [0, 0, 0],
    [0, LEG, 0],
    [LEG, LEG, 0],
  ],
  0.012,
);
const centreline = Array.from({ length: SAMPLES + 1 }, (_, step) =>
  path.getPointAt(step / SAMPLES),
);

function build(capacity = 2): PathBlobs {
  const context = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    tracker: new ResourceTracker(),
  };
  return new PathBlobs(context, 'dripRiser', 'water', capacity, path);
}

function drawnVertices(blobs: PathBlobs): Vector3[] {
  const { geometry } = blobs.mesh;
  const index = geometry.getIndex();
  const position = geometry.getAttribute('position');
  if (!index) return [];
  return Array.from({ length: geometry.drawRange.count }, (_, at) =>
    new Vector3().fromBufferAttribute(position, index.getX(at)),
  );
}

function distanceToPath(point: Vector3): number {
  return Math.min(...centreline.map((centre) => centre.distanceTo(point)));
}

describe('path blobs', () => {
  it('bends a blob with the path so it stays inside the bore', () => {
    const blobs = build();
    const corner = LEG - 0.004;
    blobs
      .begin()
      .add(corner - 0.014, corner + 0.014, RADIUS)
      .end();
    const reach = drawnVertices(blobs).map(distanceToPath);
    expect(reach.length).toBeGreaterThan(0);
    expect(Math.max(...reach)).toBeLessThan(BORE);
  });

  it('faces every drawn triangle outward', () => {
    const blobs = build();
    blobs.begin().add(0.03, 0.05, RADIUS).end();
    const { geometry } = blobs.mesh;
    const normal = geometry.getAttribute('normal');
    const index = geometry.getIndex();
    const corners = drawnVertices(blobs);
    const edge = new Vector3();
    const facing = new Vector3();
    for (let at = 0; at < corners.length; at += TRIANGLE_CORNERS) {
      const [a, b, c] = corners.slice(at, at + TRIANGLE_CORNERS);
      facing.subVectors(b, a).cross(edge.subVectors(c, a));
      if (facing.lengthSq() === 0) continue;
      const shaded = new Vector3().fromBufferAttribute(normal, index?.getX(at) ?? 0);
      expect(facing.dot(shaded)).toBeGreaterThan(0);
    }
  });

  it('draws only the blobs added since the last begin', () => {
    const blobs = build();
    blobs.begin().add(0.01, 0.03, RADIUS).add(0.04, 0.06, RADIUS).end();
    const two = blobs.mesh.geometry.drawRange.count;
    blobs.begin().add(0.01, 0.03, RADIUS).end();
    expect(blobs.mesh.geometry.drawRange.count).toBe(two / 2);
    blobs.begin().end();
    expect(blobs.mesh.visible).toBe(false);
  });

  it('ignores blobs past its capacity and hides with the far droplets', () => {
    const blobs = build(1);
    blobs.begin().add(0.01, 0.03, RADIUS).add(0.04, 0.06, RADIUS).end();
    const one = blobs.mesh.geometry.drawRange.count;
    expect(one).toBe(blobs.mesh.geometry.getIndex()?.count);
    showDroplets(blobs.mesh, false);
    expect(blobs.mesh.visible).toBe(false);
    showDroplets(blobs.mesh, true);
    expect(blobs.mesh.visible).toBe(true);
  });
});
