import { describe, expect, it } from 'vitest';
import type { GaitId, Pose } from '../ids';
import { FOOT_DOWN_M, MID_FOOT, SEGMENT_MASS_KG, balanceAt, contactsAt } from './balance';
import type { Contacts } from './balance';
import { PART } from './layout';
import { FIT_KEYS, STEP_SECONDS } from './phases';
import { BODY_MASS_KG, GRAVITY } from './scale';
import { FOOT, GRASP_POINT, forwardKinematics, localToWorld, restPose } from './skeleton';

const SHARE_DIGITS = 2;
const EXACT = 9;
const LIFTED_HIP_RAD = 0.5;
const LIFTED_KNEE_RAD = 1;
const RAISED_M = 0.01;
const HALF_STEP = 0.5;

const standing: Contacts = { gait: 'gen2', progress: { right: MID_FOOT, left: MID_FOOT } };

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

  it('walks the gen2 pressure point from heel to toe hinge and keeps the flat one mid-foot', () => {
    const skeleton = forwardKinematics(leftFootUp());
    const ankleZ = skeleton.rightFoot.position[2];
    const at = (gait: GaitId, progress: number) =>
      balanceAt(skeleton, { gait, progress: { right: progress, left: progress } }, null).cop[2] -
      ankleZ;
    expect(at('gen2', 0)).toBeCloseTo(FOOT.heelZ, EXACT);
    expect(at('gen2', 1)).toBeCloseTo(FOOT.toeHingeZ, EXACT);
    [0, 1].forEach((progress) =>
      expect(at('flat', progress)).toBeCloseTo((FOOT.heelZ + FOOT.toeHingeZ) / 2, EXACT),
    );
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
});
