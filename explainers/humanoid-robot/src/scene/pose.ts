import { Quaternion, Vector3 } from 'three';
import type { Matrix4, Object3D } from 'three';
import type { SegmentId, SkeletonTransforms } from '../ids';

const UNIT_SCALE = new Vector3(1, 1, 1);
const position = new Vector3();
const rotation = new Quaternion();

export function segmentMatrix(skeleton: SkeletonTransforms, id: SegmentId, out: Matrix4): Matrix4 {
  const transform = skeleton[id];
  position.set(...transform.position);
  rotation.set(...transform.quaternion);
  return out.compose(position, rotation, UNIT_SCALE);
}

export function applySkeleton(
  objects: ReadonlyMap<SegmentId, Object3D>,
  skeleton: SkeletonTransforms,
): void {
  objects.forEach((object, id) => {
    const transform = skeleton[id];
    object.position.set(...transform.position);
    object.quaternion.set(...transform.quaternion);
  });
}
