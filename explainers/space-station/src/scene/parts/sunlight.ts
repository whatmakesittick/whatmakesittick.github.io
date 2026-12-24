import { Box3, Matrix4, Vector3 } from 'three';
import type { Camera, DirectionalLight, Object3D } from 'three';
import type { PartContext } from './context';

const SHADOW = {
  size: 4096,
  softwareSize: 1536,
  bias: -0.0004,
  normalBias: 0.03,
  margin: 1,
  radius: 1.4,
} as const;
const VIEW = { spare: 0.12, loosest: 2.2 } as const;
const CORNERS = 8;
const STEEP = 0.99;

function corner(box: Box3, index: number, target: Vector3): Vector3 {
  return target.set(
    index & 1 ? box.max.x : box.min.x,
    index & 2 ? box.max.y : box.min.y,
    index & 4 ? box.max.z : box.min.z,
  );
}

function face(box: Box3): number {
  return (box.max.x - box.min.x) * (box.max.y - box.min.y);
}

function covers(outer: Box3, inner: Box3): boolean {
  return (
    outer.min.x <= inner.min.x &&
    outer.max.x >= inner.max.x &&
    outer.min.y <= inner.min.y &&
    outer.max.y >= inner.max.y
  );
}

export interface Sunlight {
  aim(direction: Vector3): void;
  follow(camera: Camera): void;
}

export function createSunlight(
  context: PartContext,
  light: DirectionalLight,
  station: Object3D,
): Sunlight {
  const size = context.software ? SHADOW.softwareSize : SHADOW.size;
  light.castShadow = true;
  light.shadow.autoUpdate = false;
  light.shadow.mapSize.set(size, size);
  light.shadow.bias = SHADOW.bias;
  light.shadow.normalBias = SHADOW.normalBias;
  light.shadow.radius = context.software ? 1 : SHADOW.radius;

  const extent = new Box3();
  const covered = new Box3();
  const toSunView = new Matrix4();
  const fromSunView = new Matrix4();
  const toSun = new Vector3();
  const point = new Vector3();

  const measure = (): void => {
    extent.makeEmpty();
    station.traverse((object) => {
      const geometry =
        'geometry' in object
          ? (object.geometry as { boundingBox: Box3 | null; computeBoundingBox(): void })
          : null;
      if (!geometry || !object.castShadow) return;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (!geometry.boundingBox) return;
      for (let i = 0; i < CORNERS; i += 1)
        extent.expandByPoint(
          corner(geometry.boundingBox, i, point)
            .applyMatrix4(object.matrixWorld)
            .applyMatrix4(toSunView),
        );
    });
    extent.expandByScalar(SHADOW.margin);
  };

  const cover = (box: Box3): void => {
    covered.copy(box);
    const { camera } = light.shadow;
    const centre = box.getCenter(new Vector3());
    const reach = box.getSize(new Vector3()).multiplyScalar(0.5);
    centre.z = (extent.min.z + extent.max.z) / 2;
    const depth = extent.max.z - extent.min.z;
    light.target.position.copy(centre.applyMatrix4(fromSunView));
    light.position.copy(light.target.position).addScaledVector(toSun, depth / 2);
    light.target.updateMatrixWorld();
    camera.left = -reach.x;
    camera.right = reach.x;
    camera.bottom = -reach.y;
    camera.top = reach.y;
    camera.near = 0;
    camera.far = depth;
    camera.updateProjectionMatrix();
    light.shadow.needsUpdate = true;
  };

  const seenBy = (camera: Camera): Box3 => {
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld);
    const middle = extent.getCenter(new Vector3()).applyMatrix4(fromSunView);
    const far = eye.distanceTo(middle) + extent.getSize(point).length() / 2;
    const seen = new Box3().expandByPoint(point.copy(eye).applyMatrix4(toSunView));
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        point.set(x, y, 0.5).unproject(camera).sub(eye).normalize().multiplyScalar(far).add(eye);
        seen.expandByPoint(point.applyMatrix4(toSunView));
      }
    return seen;
  };

  return {
    aim(direction) {
      const { camera } = light.shadow;
      const steep = Math.abs(direction.y) > STEEP;
      toSun.copy(direction);
      station.updateMatrixWorld(true);
      camera.position.copy(direction);
      camera.up.set(0, steep ? 0 : 1, steep ? 1 : 0);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld(true);
      fromSunView.copy(camera.matrixWorld);
      toSunView.copy(fromSunView).invert();
      measure();
      cover(extent);
    },
    follow(camera) {
      if (context.software) return;
      camera.updateMatrixWorld();
      const seen = seenBy(camera).intersect(extent);
      if (seen.isEmpty()) return;
      const spare = seen.getSize(point).multiplyScalar(VIEW.spare);
      const wanted = seen.clone().expandByVector(spare).intersect(extent);
      if (covers(covered, seen) && face(covered) < face(wanted) * VIEW.loosest) return;
      cover(wanted);
    },
  };
}
