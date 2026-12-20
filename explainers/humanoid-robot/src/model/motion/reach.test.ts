import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { FIT_IDS, GAIT_IDS, GRIP_IDS } from '../../ids';
import type { FitId, GaitId, Point, Pose, SegmentId, SkeletonTransforms } from '../../ids';
import { fitAt } from '../fit';
import { kneeLinkage } from '../knee';
import { PART_IN_HAND, PART_ROD_EYE, PART_UPPER_EYE } from '../layout';
import {
  SEAT_KEYS,
  linkagePinWorld,
  partPathAt,
  unfinishedThigh,
  upperPinWorld,
} from '../partPath';
import { FIT_KEYS } from '../phases';
import { JOINT_SPECS, SEGMENT_ENDS, forwardKinematics, localToWorld } from '../skeleton';
import { unfinishedPoseAt } from '../unfinished';
import { basePose } from './body';
import { handOnPart } from './hand';
import { ARM_REACH_M } from './limbs';
import { upperBody } from './upper';
import { poseAt } from '.';

const SAMPLE_SECONDS = 0.02;
const PRINT_SECONDS = 0.1;
const SPARE_M = 0.03;
const MAX_LEAN_RAD = toRadians(15);
const SWING_SAMPLES = 8;
const PATH_TOLERANCE_M = 0.003;
const TURN_TOLERANCE_RAD = toRadians(1);
const SEAT_TOLERANCE_M = 0.001;
const HUMP_SHARE = 0.2;
const HEAD_TOLERANCE_RAD = toRadians(15);
const HEAD_SETTLE_SECONDS = 0.3;
const MILLIMETRES = 1000;
const DEGREES = 180 / Math.PI;
const LIMIT_SLACK_RAD = 1e-9;
const THIGH_FRAME = { halfWidth: 0.03, back: 0.01, front: 0.045, length: 0.407 };
const UPPER_BODY_JOINT = /^(torso|neck|(right|left)(Shoulder|Elbow|Wrist))/;

const ARM_SEGMENTS: readonly SegmentId[] = [
  'rightHand',
  'rightThumb1',
  'rightThumb2',
  'rightThumb3',
  ...(['Index', 'Middle', 'Ring', 'Little'] as const).flatMap((finger) =>
    ([1, 2, 3] as const).map((i): SegmentId => `right${finger}${i}`),
  ),
];
const TIP_SEGMENTS: readonly SegmentId[] = [
  'rightThumb3',
  'rightIndex3',
  'rightMiddle3',
  'rightRing3',
  'rightLittle3',
];

interface Window {
  readonly name: string;
  readonly from: number;
  readonly to: number;
}

function choices(fit: FitId, gait: GaitId) {
  return { fit, gait, kneeBend: null };
}

function samples(from: number, to: number, step = SAMPLE_SECONDS): number[] {
  const count = Math.round((to - from) / step);
  return Array.from({ length: count + 1 }, (_, i) => from + i * step);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function skeletonAt(seconds: number, fit: FitId, gait: GaitId): SkeletonTransforms {
  return forwardKinematics(poseAt(seconds, choices(fit, gait)));
}

function graspAt(seconds: number, fit: FitId, gait: GaitId): Point {
  return localToWorld(skeletonAt(seconds, fit, gait).rightHand, PART_IN_HAND.offset);
}

function speedAt(seconds: number, fit: FitId, gait: GaitId): number {
  const half = SAMPLE_SECONDS / 2;
  return (
    distance(graspAt(seconds + half, fit, gait), graspAt(seconds - half, fit, gait)) /
    SAMPLE_SECONDS
  );
}

function windows(fit: FitId): Window[] {
  const { upper, rod } = SEAT_KEYS[fit];
  const approach: Window[] =
    fit === 'clean'
      ? [{ name: 'approach', from: FIT_KEYS.prePin, to: upper }]
      : [
          { name: 'approach', from: FIT_KEYS.prePin, to: FIT_KEYS.bump },
          { name: 'back-out', from: FIT_KEYS.bump, to: FIT_KEYS.backedOut },
          { name: 'second approach', from: FIT_KEYS.backedOut, to: upper },
        ];
  return [
    { name: 'reach', from: FIT_KEYS.reachStart, to: FIT_KEYS.prePin },
    ...approach,
    { name: 'swing', from: upper, to: rod },
    { name: 'withdraw', from: FIT_KEYS.fingersOpen, to: FIT_KEYS.withdrawn },
  ];
}

function humps(speeds: readonly number[]): number {
  const peak = Math.max(...speeds);
  return speeds.filter(
    (speed, i) =>
      i > 0 &&
      i < speeds.length - 1 &&
      speed > HUMP_SHARE * peak &&
      speed >= speeds[i - 1] &&
      speed > speeds[i + 1],
  ).length;
}

function insideThighFrame(point: Point): boolean {
  const thigh = unfinishedThigh();
  const local = new Vector3(...point)
    .sub(new Vector3(...thigh.position))
    .applyQuaternion(new Quaternion(...thigh.quaternion).invert());
  return (
    Math.abs(local.x) < THIGH_FRAME.halfWidth &&
    local.y < 0 &&
    local.y > -THIGH_FRAME.length &&
    local.z > THIGH_FRAME.back &&
    local.z < THIGH_FRAME.front
  );
}

function handPoints(skeleton: SkeletonTransforms): Point[] {
  return [
    ...ARM_SEGMENTS.map((id) => skeleton[id].position),
    ...TIP_SEGMENTS.map((id) => localToWorld(skeleton[id], SEGMENT_ENDS[id])),
  ];
}

function rawArm(seconds: number, fit: FitId, gait: GaitId): Pose['joints'] {
  const base = basePose(seconds, gait, null);
  return { ...base.joints, ...upperBody(seconds, choices(fit, gait), base) } as Pose['joints'];
}

function eyeGaps(seconds: number, fit: FitId): string {
  const skeleton = skeletonAt(seconds, fit, 'gen2');
  const { part } = fitAt(seconds, { fit, grip: 'right' }, skeleton);
  const upper = distance(localToWorld(part, PART_UPPER_EYE), upperPinWorld()) * MILLIMETRES;
  const knee = unfinishedPoseAt(seconds, true).joints.rightKneePitch;
  const rod = distance(localToWorld(part, PART_ROD_EYE), linkagePinWorld(knee)) * MILLIMETRES;
  return `${seconds.toFixed(1)} s upper ${upper.toFixed(1)} mm, rod ${rod.toFixed(1)} mm`;
}

describe('reach', () => {
  it('reaches the grip at the pre-pin pose, the upper pin and along the swing with 3 cm to spare', () => {
    const slack = FIT_IDS.flatMap((fit) => {
      const { upper, rod } = SEAT_KEYS[fit];
      const swing = samples(upper, rod, (rod - upper) / SWING_SAMPLES);
      const miss = fit === 'miss' ? [FIT_KEYS.bump, FIT_KEYS.backedOut] : [];
      return [FIT_KEYS.prePin, ...miss, ...swing, FIT_KEYS.pressed].map((seconds) => {
        const pose = poseAt(seconds, choices(fit, 'gen2'));
        expect(pose.root.pitch).toBeLessThanOrEqual(MAX_LEAN_RAD);
        const shoulder = forwardKinematics(pose).rightUpperArm.position;
        const part = partPathAt(seconds, fit);
        if (!part) throw new Error(`no path at ${seconds}`);
        return ARM_REACH_M - distance(shoulder, handOnPart(part).position);
      });
    });
    expect(Math.min(...slack)).toBeGreaterThanOrEqual(SPARE_M);
  });

  it('moves the right hand with one rise and fall of speed in each move', () => {
    const report: string[] = [];
    FIT_IDS.forEach((fit) =>
      GAIT_IDS.forEach((gait) =>
        windows(fit).forEach(({ name, from, to }) => {
          const speeds = samples(from, to).map((seconds) => speedAt(seconds, fit, gait));
          report.push(`${fit} ${gait} ${name}: ${humps(speeds)} hump`);
          expect(humps(speeds), `${fit} ${gait} ${name}`).toBe(1);
        }),
      ),
    );
    const printed = samples(FIT_KEYS.reachStart, FIT_KEYS.stood, PRINT_SECONDS).map(
      (seconds) =>
        `${seconds.toFixed(1)} ${FIT_IDS.map((fit) => speedAt(seconds, fit, 'gen2').toFixed(3)).join(' ')}`,
    );
    console.info(`hand speed m/s (clean miss)\n${printed.join('\n')}\n${report.join('\n')}`);
  });

  it('holds the part where its path puts it from the pre-pin pose to the press', () => {
    FIT_IDS.forEach((fit) =>
      GAIT_IDS.forEach((gait) =>
        samples(FIT_KEYS.prePin, FIT_KEYS.pressed).forEach((seconds) => {
          const part = partPathAt(seconds, fit);
          if (!part) throw new Error(`no path at ${seconds}`);
          const hand = skeletonAt(seconds, fit, gait).rightHand;
          const wanted = handOnPart(part);
          expect(distance(localToWorld(hand, PART_IN_HAND.offset), part.position)).toBeLessThan(
            PATH_TOLERANCE_M,
          );
          const turn = new Quaternion(...hand.quaternion);
          expect(turn.angleTo(new Quaternion(...wanted.quaternion))).toBeLessThan(
            TURN_TOLERANCE_RAD,
          );
        }),
      ),
    );
  });

  it('seats each eye on its pin and keeps it there', () => {
    FIT_IDS.forEach((fit) => {
      const { upper, rod } = SEAT_KEYS[fit];
      samples(upper, FIT_KEYS.flexStart).forEach((seconds) => {
        const skeleton = skeletonAt(seconds, fit, 'gen2');
        const { part } = fitAt(seconds, { fit, grip: 'right' }, skeleton);
        expect(distance(localToWorld(part, PART_UPPER_EYE), upperPinWorld())).toBeLessThan(
          SEAT_TOLERANCE_M,
        );
        if (seconds < rod) return;
        const knee = unfinishedPoseAt(seconds, true).joints.rightKneePitch;
        expect(distance(localToWorld(part, PART_ROD_EYE), linkagePinWorld(knee))).toBeLessThan(
          SEAT_TOLERANCE_M,
        );
      });
    });
    const moments = [
      FIT_KEYS.prePin,
      FIT_KEYS.bump,
      FIT_KEYS.backedOut,
      FIT_KEYS.upperSeated,
      FIT_KEYS.missUpperSeated,
      FIT_KEYS.rodSeated,
      FIT_KEYS.missRodSeated,
      FIT_KEYS.pressed,
    ];
    const gaps = FIT_IDS.flatMap((fit) =>
      moments.map((seconds) => `${fit} ${eyeGaps(seconds, fit)}`),
    );
    console.info(`eye to pin\n${gaps.join('\n')}`);
    expect(kneeLinkage(toRadians(8)).actuatorLength).toBeCloseTo(0.3, 3);
  });

  it('keeps the part and the right hand out of the unfinished thigh frame', () => {
    FIT_IDS.forEach((fit) =>
      GAIT_IDS.forEach((gait) =>
        samples(FIT_KEYS.reachStart, FIT_KEYS.stood).forEach((seconds) => {
          const skeleton = skeletonAt(seconds, fit, gait);
          handPoints(skeleton).forEach((point) =>
            expect(insideThighFrame(point), `${fit} ${gait} hand at ${seconds}`).toBe(false),
          );
          GRIP_IDS.forEach((grip) => {
            const { part, place } = fitAt(seconds, { fit, grip }, skeleton);
            if (place !== 'hand' && place !== 'falling' && place !== 'floor') return;
            [PART_UPPER_EYE, [0, 0, 0] as Point, PART_ROD_EYE].forEach((local) =>
              expect(insideThighFrame(localToWorld(part, local))).toBe(false),
            );
          });
        }),
      ),
    );
  });

  it('turns the head to the right hand while fitting', () => {
    FIT_IDS.forEach((fit) =>
      GAIT_IDS.forEach((gait) =>
        samples(FIT_KEYS.reachStart + HEAD_SETTLE_SECONDS, FIT_KEYS.withdrawn).forEach(
          (seconds) => {
            const skeleton = skeletonAt(seconds, fit, gait);
            const head = skeleton.head;
            const forward = new Vector3(0, 0, 1).applyQuaternion(
              new Quaternion(...head.quaternion),
            );
            const grasp = localToWorld(skeleton.rightHand, PART_IN_HAND.offset);
            const towards = new Vector3(...grasp).sub(new Vector3(...head.position));
            expect(forward.angleTo(towards) * DEGREES, `${fit} ${gait} ${seconds}`).toBeLessThan(
              HEAD_TOLERANCE_RAD * DEGREES,
            );
          },
        ),
      ),
    );
  });

  it('keeps the arm joints inside their limits before any clamping', () => {
    FIT_IDS.forEach((fit) =>
      GAIT_IDS.forEach((gait) =>
        samples(0, FIT_KEYS.stood).forEach((seconds) => {
          const joints = rawArm(seconds, fit, gait);
          Object.entries(joints)
            .filter(([id]) => UPPER_BODY_JOINT.test(id))
            .forEach(([id, angle]) => {
              const spec = JOINT_SPECS[id as keyof typeof JOINT_SPECS];
              expect(angle, `${id} ${fit} ${gait} ${seconds}`).toBeGreaterThanOrEqual(
                spec.min - LIMIT_SLACK_RAD,
              );
              expect(angle, `${id} ${fit} ${gait} ${seconds}`).toBeLessThanOrEqual(
                spec.max + LIMIT_SLACK_RAD,
              );
            });
        }),
      ),
    );
  });
});
