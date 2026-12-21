import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { FIT_IDS, GAIT_IDS, GRIP_IDS, JOINT_IDS, SIDE_IDS } from '../../ids';
import type { FitId, GaitId, Point, Pose } from '../../ids';
import { fitAt } from '../fit';
import { FOOTFALLS, PART_IN_HAND } from '../layout';
import { partPathAt } from '../partPath';
import { CYCLE_SECONDS, FIT_KEYS } from '../phases';
import { FOOT, JOINT_SPECS, forwardKinematics, localToWorld } from '../skeleton';
import { footPhaseAt } from './feet';
import { poseAt } from '.';

const SAMPLE_SECONDS = 0.05;
const SAMPLES = Math.round(CYCLE_SECONDS / SAMPLE_SECONDS) + 1;
const MILLIMETRE = 0.001;
const PATH_TOLERANCE_M = 0.003;
const MAX_LEAN_RAD = toRadians(15);
const KNEE_BENDS_DEG = [0, 20, 40, 60, 80, 100, 110];
const BENT_SECONDS = [0.35, 5, 12, 25];
const HEEL_DOWN_SECONDS = 0.1;

function seconds(): number[] {
  return Array.from({ length: SAMPLES }, (_, i) => i * SAMPLE_SECONDS);
}

function choices(fit: FitId, gait: GaitId) {
  return { fit, gait, kneeBend: null };
}

function expectWithinLimits(pose: Pose): void {
  expect(Object.keys(pose.joints).sort()).toEqual([...JOINT_IDS].sort());
  JOINT_IDS.forEach((id) => {
    const angle = pose.joints[id];
    expect(Number.isFinite(angle)).toBe(true);
    expect(angle).toBeGreaterThanOrEqual(JOINT_SPECS[id].min);
    expect(angle).toBeLessThanOrEqual(JOINT_SPECS[id].max);
  });
  pose.root.position.forEach((value) => expect(Number.isFinite(value)).toBe(true));
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('reference motion', () => {
  it('returns all 64 joints, finite and inside their limits, all along', () => {
    FIT_IDS.forEach((fit) =>
      GAIT_IDS.forEach((gait) =>
        seconds().forEach((at) => {
          const pose = poseAt(at, choices(fit, gait));
          expectWithinLimits(pose);
          const skeleton = forwardKinematics(pose);
          GRIP_IDS.forEach((grip) => {
            const { part } = fitAt(at, { fit, grip }, skeleton);
            [...part.position, ...part.quaternion].forEach((value) =>
              expect(Number.isFinite(value)).toBe(true),
            );
          });
        }),
      ),
    );
  });

  it('puts every heel down where the layout puts the footfall', () => {
    GAIT_IDS.forEach((gait) =>
      FOOTFALLS.filter(({ lands }) => lands >= 0).forEach(({ side, lands, ankle }) => {
        const at = lands + HEEL_DOWN_SECONDS;
        const skeleton = forwardKinematics(poseAt(at, choices('clean', gait)));
        const heel = localToWorld(skeleton[`${side}Foot`], [0, FOOT.soleY, FOOT.heelZ]);
        const wanted: Point = [ankle[0], 0, ankle[2] + FOOT.heelZ];
        expect(footPhaseAt(side, at).kind).toBe('stance');
        expect(distance(heel, wanted)).toBeLessThan(MILLIMETRE);
      }),
    );
  });

  it('holds the part on its path from the pre-pin pose to the press', () => {
    FIT_IDS.forEach((fit) =>
      seconds()
        .filter((at) => at >= FIT_KEYS.prePin && at <= FIT_KEYS.pressed)
        .forEach((at) => {
          const part = partPathAt(at, fit);
          const skeleton = forwardKinematics(poseAt(at, choices(fit, 'gen2')));
          const grasp = localToWorld(skeleton.rightHand, PART_IN_HAND.offset);
          expect(part).not.toBeNull();
          if (part) expect(distance(grasp, part.position)).toBeLessThan(PATH_TOLERANCE_M);
        }),
    );
  });

  it('leans the trunk at most 15 degrees in the crouch', () => {
    seconds().forEach((at) => {
      const { root } = poseAt(at, choices('miss', 'gen2'));
      expect(root.pitch).toBeLessThanOrEqual(MAX_LEAN_RAD);
      expect(root.pitch).toBeGreaterThanOrEqual(0);
    });
    const crouched = poseAt(FIT_KEYS.crouched, choices('clean', 'gen2'));
    expect(crouched.joints.rightKneePitch).toBeCloseTo(toRadians(40), 2);
  });

  it('bends both knees to the override, feet side by side on the floor', () => {
    KNEE_BENDS_DEG.forEach((bend) =>
      BENT_SECONDS.forEach((at) => {
        const kneeBend = toRadians(bend);
        const pose = poseAt(at, { fit: 'clean', gait: 'gen2', kneeBend });
        expectWithinLimits(pose);
        expect(pose.joints.rightKneePitch).toBeCloseTo(kneeBend, 9);
        expect(pose.joints.leftKneePitch).toBeCloseTo(kneeBend, 9);
        const skeleton = forwardKinematics(pose);
        SIDE_IDS.forEach((side) => {
          const heel = localToWorld(skeleton[`${side}Foot`], [0, FOOT.soleY, FOOT.heelZ]);
          const toe = localToWorld(skeleton[`${side}Toe`], [0, 0, 0]);
          expect(heel[1]).toBeCloseTo(0, 6);
          expect(toe[1]).toBeCloseTo(FOOT.toeHingeY - FOOT.soleY, 6);
        });
        expect(skeleton.rightFoot.position[2]).toBeCloseTo(skeleton.leftFoot.position[2], 9);
      }),
    );
  });

  it('clamps the second to the cycle', () => {
    expect(poseAt(-1, choices('clean', 'gen2'))).toEqual(poseAt(0, choices('clean', 'gen2')));
    expect(poseAt(CYCLE_SECONDS + 1, choices('clean', 'flat'))).toEqual(
      poseAt(CYCLE_SECONDS, choices('clean', 'flat')),
    );
  });
});
