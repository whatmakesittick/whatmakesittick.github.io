import { describe, expect, it } from 'vitest';
import { QUARTER_TURN } from '@core/math';
import { JOINT_IDS, SEGMENT_IDS, SIDE_IDS } from '../ids';
import type { JointId, Point, Pose, SegmentId, Side, SkeletonTransforms } from '../ids';
import {
  FOOT,
  GRASP_POINT,
  JOINTS,
  JOINT_SPECS,
  REST_ROOT,
  SEGMENTS,
  SEGMENT_ENDS,
  SOLE_BELOW_ANKLE_M,
  clampToLimits,
  forwardKinematics,
  localToWorld,
  restPose,
} from './skeleton';

const HEAD_TOP_M = 1.73;
const SHOULDER_HEIGHT_M = 1.405;
const SHOULDER_HALF_SPAN_M = 0.225;
const MIDDLE_TIP_HEIGHT_M = 0.68;
const NEAR_M = 0.01;
const TURN = 0.4;
const MIRROR_ANGLES = [0.3, -0.2, 0.5, 0.7, 0.25, -0.15, 0.1, 0.12, 0.08, 0.6, 0.9, -0.2, 0.1];
const SIDE_X: Readonly<Record<Side, number>> = { right: -1, left: 1 };
const FORWARD: Point = [0, 0, 1];
const DOWN: Point = [0, -1, 0];

function poseWith(angles: Partial<Record<JointId, number>>, root = REST_ROOT): Pose {
  return { root, joints: { ...restPose().joints, ...angles } };
}

function pointOf(skeleton: SkeletonTransforms, id: SegmentId, local: Point = [0, 0, 0]): Point {
  return localToWorld(skeleton[id], local);
}

function tipOf(skeleton: SkeletonTransforms, id: SegmentId): Point {
  return pointOf(skeleton, id, SEGMENT_ENDS[id]);
}

function directionOf(skeleton: SkeletonTransforms, id: SegmentId, local: Point): Point {
  const [x, y, z] = pointOf(skeleton, id, local);
  const [ox, oy, oz] = skeleton[id].position;
  return [x - ox, y - oy, z - oz];
}

function medial(side: Side): number {
  return -SIDE_X[side];
}

const REST = forwardKinematics(restPose());

describe('skeleton', () => {
  it('lists 64 joints and 48 segments in id order, parents first', () => {
    expect(JOINTS.map(({ id }) => id)).toEqual([...JOINT_IDS]);
    expect(SEGMENTS.map(({ id }) => id)).toEqual([...SEGMENT_IDS]);
    SEGMENTS.forEach(({ id, parent }) => {
      if (parent !== null)
        expect(SEGMENT_IDS.indexOf(parent)).toBeLessThan(SEGMENT_IDS.indexOf(id));
    });
    expect(SEGMENTS.filter(({ parent }) => parent === null).map(({ id }) => id)).toEqual([
      'pelvis',
    ]);
  });

  it('stands 1.73 m tall in the rest pose with the shoulders and hands of the spec', () => {
    expect(tipOf(REST, 'head')[1]).toBeCloseTo(HEAD_TOP_M, 9);
    SIDE_IDS.forEach((side) => {
      const [x, y] = REST[`${side}UpperArm`].position;
      expect(y).toBeCloseTo(SHOULDER_HEIGHT_M, 9);
      expect(x).toBeCloseTo(SIDE_X[side] * SHOULDER_HALF_SPAN_M, 9);
      expect(Math.abs(tipOf(REST, `${side}Middle3`)[1] - MIDDLE_TIP_HEIGHT_M)).toBeLessThan(NEAR_M);
    });
  });

  it('puts the sole 0.125 m below the ankle, on the floor at rest', () => {
    SIDE_IDS.forEach((side) => {
      const ankle = REST[`${side}Foot`].position;
      expect(ankle[1]).toBeCloseTo(SOLE_BELOW_ANKLE_M, 9);
      expect(pointOf(REST, `${side}Foot`, [0, FOOT.soleY, FOOT.heelZ])[1]).toBeCloseTo(0, 9);
      expect(tipOf(REST, `${side}Toe`)).toEqual([
        expect.closeTo(ankle[0], 9),
        expect.closeTo(0, 9),
        expect.closeTo(FOOT.toeTipZ, 9),
      ]);
    });
  });

  it('keeps every frame aligned with the world at rest', () => {
    SEGMENT_IDS.forEach((id) =>
      expect(REST[id].quaternion).toEqual([0, 0, 0, 1].map((value) => expect.closeTo(value, 12))),
    );
  });

  it('bends the knee back, the hip and the arm forward', () => {
    const knee = forwardKinematics(poseWith({ rightKneePitch: TURN }));
    expect(knee.rightFoot.position[2]).toBeLessThan(REST.rightFoot.position[2]);
    const hip = forwardKinematics(poseWith({ rightHipPitch: TURN }));
    expect(hip.rightShin.position[2]).toBeGreaterThan(REST.rightShin.position[2]);
    const shoulder = forwardKinematics(poseWith({ rightShoulderPitch: TURN }));
    expect(shoulder.rightHand.position[2]).toBeGreaterThan(REST.rightHand.position[2]);
    const elbow = forwardKinematics(poseWith({ rightElbowPitch: TURN }));
    expect(elbow.rightHand.position[2]).toBeGreaterThan(REST.rightHand.position[2]);
  });

  it('turns and leans the torso to the left', () => {
    const yaw = forwardKinematics(poseWith({ torsoYaw: TURN }));
    expect(yaw.rightUpperArm.position[2]).toBeGreaterThan(REST.rightUpperArm.position[2]);
    const roll = forwardKinematics(poseWith({ torsoRoll: TURN }));
    expect(roll.head.position[0]).toBeGreaterThan(0);
  });

  it('turns the head left and tips it down', () => {
    const yaw = forwardKinematics(poseWith({ neckYaw: TURN }));
    expect(directionOf(yaw, 'head', FORWARD)[0]).toBeGreaterThan(0);
    const pitch = forwardKinematics(poseWith({ neckPitch: TURN }));
    expect(directionOf(pitch, 'head', FORWARD)[1]).toBeLessThan(0);
  });

  it('lifts the toe tip with the ankle and the toe joints', () => {
    const restTip = tipOf(REST, 'rightToe')[1];
    expect(
      tipOf(forwardKinematics(poseWith({ rightAnklePitch: TURN })), 'rightToe')[1],
    ).toBeGreaterThan(restTip);
    expect(
      tipOf(forwardKinematics(poseWith({ rightToePitch: TURN })), 'rightToe')[1],
    ).toBeGreaterThan(restTip);
  });

  it('turns the turning joints the anatomical way on both sides', () => {
    SIDE_IDS.forEach((side) => {
      const out = SIDE_X[side];
      const inward = medial(side);
      const roll = forwardKinematics(poseWith({ [`${side}ShoulderRoll`]: TURN }));
      expect(roll[`${side}Hand`].position[0] * out).toBeGreaterThan(
        REST[`${side}Hand`].position[0] * out,
      );
      const bent = { [`${side}ElbowPitch`]: QUARTER_TURN };
      const yawed = forwardKinematics(poseWith({ ...bent, [`${side}ShoulderYaw`]: TURN }));
      const straight = forwardKinematics(poseWith(bent));
      expect(yawed[`${side}Hand`].position[0] * inward).toBeGreaterThan(
        straight[`${side}Hand`].position[0] * inward,
      );
      const hipRoll = forwardKinematics(poseWith({ [`${side}HipRoll`]: TURN }));
      expect(hipRoll[`${side}Foot`].position[0] * out).toBeGreaterThan(
        REST[`${side}Foot`].position[0] * out,
      );
      const hipYaw = forwardKinematics(poseWith({ [`${side}HipYaw`]: TURN }));
      expect(directionOf(hipYaw, `${side}Foot`, FORWARD)[0] * out).toBeGreaterThan(0);
      const ankleRoll = forwardKinematics(poseWith({ [`${side}AnkleRoll`]: TURN }));
      expect(directionOf(ankleRoll, `${side}Foot`, DOWN)[0] * inward).toBeGreaterThan(0);
    });
  });

  it('moves the hand and the digits towards the palm and the thumb on both sides', () => {
    SIDE_IDS.forEach((side) => {
      const palm = medial(side);
      const restTip = tipOf(REST, `${side}Middle3`);
      const curl = forwardKinematics(poseWith({ [`${side}IndexBase`]: TURN }));
      expect(tipOf(curl, `${side}Index3`)[0] * palm).toBeGreaterThan(
        tipOf(REST, `${side}Index3`)[0] * palm,
      );
      const flex = forwardKinematics(poseWith({ [`${side}WristPitch`]: TURN }));
      expect(tipOf(flex, `${side}Middle3`)[0] * palm).toBeGreaterThan(restTip[0] * palm);
      const yaw = forwardKinematics(poseWith({ [`${side}WristYaw`]: TURN }));
      expect(tipOf(yaw, `${side}Middle3`)[2]).toBeGreaterThan(restTip[2]);
      const roll = forwardKinematics(poseWith({ [`${side}WristRoll`]: TURN }));
      expect(directionOf(roll, `${side}Hand`, [palm, 0, 0])[2]).toBeLessThan(0);
      const restThumb = tipOf(REST, `${side}Thumb3`);
      const swing = forwardKinematics(poseWith({ [`${side}ThumbSwing`]: TURN }));
      expect(tipOf(swing, `${side}Thumb3`)[0] * palm).toBeGreaterThan(restThumb[0] * palm);
      const thumbCurl = forwardKinematics(poseWith({ [`${side}ThumbBase`]: TURN }));
      expect(tipOf(thumbCurl, `${side}Thumb3`)[1]).toBeLessThan(restThumb[1]);
    });
  });

  it('turns and tilts the whole body with the root', () => {
    const turned = forwardKinematics(poseWith({}, { ...REST_ROOT, yaw: TURN }));
    expect(turned.rightUpperArm.position[2]).toBeGreaterThan(0);
    const pitched = forwardKinematics(poseWith({}, { ...REST_ROOT, pitch: TURN }));
    expect(pitched.head.position[2]).toBeGreaterThan(0);
    const rolled = forwardKinematics(poseWith({}, { ...REST_ROOT, roll: TURN }));
    expect(rolled.head.position[0]).toBeGreaterThan(0);
  });

  it('mirrors the left side onto the right', () => {
    const sided = JOINTS.filter(({ id }) => id.startsWith('right'));
    const angles = Object.fromEntries(
      sided.flatMap(({ id }, i) => {
        const angle = MIRROR_ANGLES[i % MIRROR_ANGLES.length];
        return [
          [id, angle],
          [id.replace('right', 'left'), angle],
        ];
      }),
    );
    const skeleton = forwardKinematics(poseWith(angles));
    const axes: readonly Point[] = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    SEGMENT_IDS.filter((id) => id.startsWith('right')).forEach((rightId) => {
      const leftId = rightId.replace('right', 'left') as SegmentId;
      const [x, y, z] = skeleton[rightId].position;
      expect(skeleton[leftId].position).toEqual([
        expect.closeTo(-x, 9),
        expect.closeTo(y, 9),
        expect.closeTo(z, 9),
      ]);
      axes.forEach(([ax, ay, az]) => {
        const [rx, ry, rz] = directionOf(skeleton, rightId, [-ax, ay, az]);
        expect(directionOf(skeleton, leftId, [ax, ay, az])).toEqual([
          expect.closeTo(-rx, 9),
          expect.closeTo(ry, 9),
          expect.closeTo(rz, 9),
        ]);
      });
    });
  });

  it('mirrors the grasp point', () => {
    expect(GRASP_POINT.right).toEqual([0.04, -0.075, 0]);
    expect(GRASP_POINT.left).toEqual([-0.04, -0.075, 0]);
  });

  it('clamps every joint into its limits', () => {
    const clamped = clampToLimits(
      poseWith({ rightKneePitch: -1, leftElbowPitch: 4, torsoYaw: 0.2, rightIndexMid: 3 }),
    );
    expect(clamped.joints.rightKneePitch).toBe(0);
    expect(clamped.joints.leftElbowPitch).toBe(JOINT_SPECS.leftElbowPitch.max);
    expect(clamped.joints.torsoYaw).toBe(0.2);
    expect(clamped.joints.rightIndexMid).toBe(JOINT_SPECS.rightIndexMid.max);
    JOINTS.forEach(({ min, max }) => expect(min).toBeLessThan(max));
  });
});
