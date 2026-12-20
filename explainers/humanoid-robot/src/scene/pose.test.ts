import { Matrix4, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { SegmentId } from '../ids';
import { SEGMENT_ENDS, forwardKinematics, localToWorld, restPose } from '../model/skeleton';
import { applySkeleton, segmentMatrix } from './pose';

const BENT_POSE = {
  ...restPose(),
  joints: { ...restPose().joints, rightKneePitch: 0.6, rightHipPitch: 0.4, torsoYaw: 0.2 },
};

describe('pose', () => {
  const skeleton = forwardKinematics(BENT_POSE);

  it('places each segment object on its transform', () => {
    const objects = new Map<SegmentId, Object3D>([
      ['rightShin', new Object3D()],
      ['head', new Object3D()],
    ]);
    applySkeleton(objects, skeleton);
    objects.forEach((object, id) => {
      expect(object.position.toArray()).toEqual([...skeleton[id].position]);
      expect(object.quaternion.toArray()).toEqual([...skeleton[id].quaternion]);
    });
  });

  it('builds the segment matrix that carries local points to the world', () => {
    const matrix = segmentMatrix(skeleton, 'rightShin', new Matrix4());
    const end = new Vector3(...SEGMENT_ENDS.rightShin).applyMatrix4(matrix).toArray();
    const expected = localToWorld(skeleton.rightShin, SEGMENT_ENDS.rightShin);
    end.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 12));
  });
});
