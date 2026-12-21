import { describe, expect, it } from 'vitest';
import { GAIT_IDS } from '../ids';
import type { GaitId, GripId, Pose } from '../ids';
import {
  FOOT_DOWN_M,
  MID_FOOT,
  SEGMENT_MASS_KG,
  SOLE_MARGIN_M,
  STEP_BACK_TRANSFERS,
  TRANSFER_SECONDS,
  balanceAt,
  contactsAt,
} from './balance';
import type { Contacts, Load } from './balance';
import { PART } from './layout';
import { FIT_KEYS, STEP_SECONDS } from './phases';
import { BODY_MASS_KG, GRAVITY } from './scale';
import { robotAt } from './robot';
import { FOOT, GRASP_POINT, forwardKinematics, localToWorld, restPose } from './skeleton';

const SHARE_DIGITS = 2;
const EXACT = 9;
const LIFTED_HIP_RAD = 0.5;
const LIFTED_KNEE_RAD = 1;
const RAISED_M = 0.01;
const HALF_STEP = 0.5;
const RIGHT_STRIKE_SECONDS = 1.4;
const LEFT_STRIKE_SECONDS = 2.1;
const NEARLY_ALL = 0.9;
const NEARLY_NONE = 0.1;
const FINE_SECONDS = 0.002;
const MAX_SHARE_STEP = 0.05;
const FITTING_SECONDS = 13;
const FAR_LOAD = { kg: 1000, ahead: 2, behind: -2, height: 1 } as const;

const standing: Contacts = {
  gait: 'gen2',
  progress: { right: MID_FOOT, left: MID_FOOT },
  landing: null,
  unloading: null,
};

function walkShare(seconds: number, gait: GaitId, grip: GripId = 'right'): number {
  return robotAt(seconds, { fit: 'clean', gait, grip, kneeBend: null }).balance.leftShare;
}

function fineSeconds(from: number, to: number): number[] {
  const samples = Math.round((to - from) / FINE_SECONDS) + 1;
  return Array.from({ length: samples }, (_, i) => from + i * FINE_SECONDS);
}

function largestStep(shares: readonly number[]): number {
  return Math.max(...shares.slice(1).map((share, i) => Math.abs(share - shares[i])));
}

function withJoints(pose: Pose, joints: Partial<Pose['joints']>): Pose {
  return { root: pose.root, joints: { ...pose.joints, ...joints } };
}

function raised(pose: Pose, metres: number): Pose {
  const [x, y, z] = pose.root.position;
  return { root: { ...pose.root, position: [x, y + metres, z] }, joints: pose.joints };
}

function leftFootUp(): Pose {
  return withJoints(restPose(), { leftHipPitch: LIFTED_HIP_RAD, leftKneePitch: LIFTED_KNEE_RAD });
}

describe('balance', () => {
  it('gives the model 56.7 kg over its segments', () => {
    const total = Object.values(SEGMENT_MASS_KG).reduce((sum, kg) => sum + kg, 0);
    expect(total).toBeCloseTo(BODY_MASS_KG, EXACT);
  });

  it('puts about half the weight on each foot when standing straight', () => {
    const reading = balanceAt(forwardKinematics(restPose()), standing, null);
    expect(reading.leftDown && reading.rightDown).toBe(true);
    expect(reading.leftShare).toBeCloseTo(0.5, SHARE_DIGITS);
    expect(reading.groundLeft + reading.groundRight).toBeCloseTo(BODY_MASS_KG * GRAVITY, EXACT);
    expect(reading.cop[1]).toBe(0);
  });

  it('puts all the weight on the stance foot in single support', () => {
    const reading = balanceAt(forwardKinematics(leftFootUp()), standing, null);
    expect(reading.leftDown).toBe(false);
    expect(reading.copLeft).toBeNull();
    expect(reading.leftShare).toBe(0);
    expect(reading.groundRight).toBeCloseTo(BODY_MASS_KG * GRAVITY, EXACT);
    expect(reading.cop).toEqual(reading.copRight);
  });

  it('raises the right share when the right hand holds the part', () => {
    const skeleton = forwardKinematics(restPose());
    const load = { kg: PART.massKg, point: localToWorld(skeleton.rightHand, GRASP_POINT.right) };
    const empty = balanceAt(skeleton, standing, null);
    const held = balanceAt(skeleton, standing, load);
    expect(1 - held.leftShare).toBeGreaterThan(1 - empty.leftShare);
    expect(held.groundLeft + held.groundRight).toBeCloseTo(
      (BODY_MASS_KG + PART.massKg) * GRAVITY,
      EXACT,
    );
  });

  it('counts a foot as down only within 3 mm of the floor', () => {
    const near = balanceAt(forwardKinematics(raised(restPose(), FOOT_DOWN_M / 2)), standing, null);
    expect(near.leftDown && near.rightDown).toBe(true);
    const lifted = balanceAt(
      forwardKinematics(raised(leftFootUp(), FOOT_DOWN_M / 2)),
      standing,
      null,
    );
    expect(lifted.rightDown).toBe(true);
    expect(lifted.leftDown).toBe(false);
  });

  it('keeps the lower foot as the support when neither is within 3 mm', () => {
    const reading = balanceAt(forwardKinematics(raised(leftFootUp(), RAISED_M)), standing, null);
    expect(reading.rightDown).toBe(true);
    expect(reading.leftDown).toBe(false);
    expect(reading.leftShare).toBe(0);
  });

  it('walks the gen2 pressure point from heel to toe hinge', () => {
    const skeleton = forwardKinematics(leftFootUp());
    const ankleZ = skeleton.rightFoot.position[2];
    const at = (progress: number) =>
      balanceAt(skeleton, { ...standing, progress: { right: progress, left: progress } }, null)
        .cop[2] - ankleZ;
    expect(at(0)).toBeCloseTo(FOOT.heelZ, EXACT);
    expect(at(1)).toBeCloseTo(FOOT.toeHingeZ, EXACT);
  });

  it('keeps the flat pressure point under the centre of mass, inside the sole', () => {
    const skeleton = forwardKinematics(leftFootUp());
    const ankleZ = skeleton.rightFoot.position[2];
    const flat: Contacts = { ...standing, gait: 'flat' };
    const under = balanceAt(skeleton, flat, null);
    expect(under.cop[2]).toBeCloseTo(under.com[2], EXACT);
    expect(under.lead).toBeCloseTo(0, EXACT);
    const loadAt = (z: number): Load => ({ kg: FAR_LOAD.kg, point: [0, FAR_LOAD.height, z] });
    const ahead = balanceAt(skeleton, flat, loadAt(FAR_LOAD.ahead));
    expect(ahead.cop[2] - ankleZ).toBeCloseTo(FOOT.toeTipZ - SOLE_MARGIN_M, EXACT);
    const behind = balanceAt(skeleton, flat, loadAt(FAR_LOAD.behind));
    expect(behind.cop[2] - ankleZ).toBeCloseTo(FOOT.heelZ + SOLE_MARGIN_M, EXACT);
  });

  it('places both flat pressure points so their mix sits under the centre of mass', () => {
    const reading = balanceAt(forwardKinematics(restPose()), { ...standing, gait: 'flat' }, null);
    expect(reading.leftDown && reading.rightDown).toBe(true);
    expect(reading.lead).toBeCloseTo(0, EXACT);
  });

  it('rolls each foot with its stance in the walk and stands mid-foot after it', () => {
    expect(contactsAt(0, 'gen2', false).progress).toEqual({ right: 0, left: 1 });
    expect(contactsAt(HALF_STEP * STEP_SECONDS, 'gen2', false).progress.right).toBeCloseTo(
      HALF_STEP,
      EXACT,
    );
    expect(contactsAt(FIT_KEYS.settleStart, 'gen2', false).progress).toEqual({
      right: MID_FOOT,
      left: MID_FOOT,
    });
    expect(contactsAt(HALF_STEP, 'gen2', true).progress.left).toBe(MID_FOOT);
  });

  it('measures the lead from the pressure point to the centre of mass along the walk', () => {
    const reading = balanceAt(forwardKinematics(restPose()), standing, null);
    expect(reading.lead).toBeCloseTo(reading.com[2] - reading.cop[2], EXACT);
  });

  it('moves the weight from the trailing foot to the leading one over the double support', () => {
    GAIT_IDS.forEach((gait) => {
      expect(walkShare(RIGHT_STRIKE_SECONDS, gait)).toBeGreaterThan(NEARLY_ALL);
      expect(walkShare(LEFT_STRIKE_SECONDS, gait)).toBeLessThan(NEARLY_NONE);
    });
    expect(contactsAt(RIGHT_STRIKE_SECONDS, 'gen2', false).landing).toEqual({
      side: 'right',
      done: 0,
      takesAll: true,
    });
    expect(contactsAt(RIGHT_STRIKE_SECONDS + TRANSFER_SECONDS, 'gen2', false).landing?.done).toBe(
      1,
    );
    expect(contactsAt(FIT_KEYS.settleStart, 'gen2', false).landing?.takesAll).toBe(false);
    expect(contactsAt(FIT_KEYS.settleStart, 'gen2', true).landing).toBeNull();
  });

  it('shifts the weight without a jump through the walk', () => {
    GAIT_IDS.forEach((gait) => {
      const shares = fineSeconds(0, FIT_KEYS.settleStart).map((seconds) =>
        walkShare(seconds, gait),
      );
      expect(largestStep(shares)).toBeLessThanOrEqual(MAX_SHARE_STEP);
    });
  });

  it('keeps the carried part on the right foot while fitting', () => {
    expect(1 - walkShare(FITTING_SECONDS, 'gen2', 'right')).toBeGreaterThan(
      1 - walkShare(FITTING_SECONDS, 'gen2', 'light'),
    );
  });

  it('moves the weight off the right foot, onto it and onto both in the step back', () => {
    const { offRight, ontoRight, ontoBoth } = STEP_BACK_TRANSFERS;
    expect(contactsAt(offRight.end, 'gen2', false).unloading).toEqual({ side: 'right', done: 1 });
    expect(contactsAt(ontoRight.start, 'gen2', false).unloading).toBeNull();
    expect(contactsAt(ontoRight.end, 'gen2', false).landing).toEqual({
      side: 'right',
      done: 1,
      takesAll: true,
    });
    expect(contactsAt(ontoBoth.end, 'gen2', false).landing?.takesAll).toBe(false);
    expect(walkShare(ontoRight.end, 'gen2')).toBe(0);
  });

  it('shifts the weight without a jump through the step back', () => {
    const shares = fineSeconds(FIT_KEYS.withdrawn, FIT_KEYS.stood).map((seconds) =>
      walkShare(seconds, 'gen2'),
    );
    expect(largestStep(shares)).toBeLessThanOrEqual(MAX_SHARE_STEP);
  });
});
