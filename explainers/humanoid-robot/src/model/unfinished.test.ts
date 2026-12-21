import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { JOINT_IDS } from '../ids';
import { UNFINISHED_ROOT } from './layout';
import { CYCLE_SECONDS, FIT_KEYS } from './phases';
import { JOINT_SPECS } from './skeleton';
import { unfinishedPoseAt, visorLightAt } from './unfinished';

const SAMPLE_SECONDS = 0.05;
const SAMPLES = Math.round(CYCLE_SECONDS / SAMPLE_SECONDS) + 1;
const DEGREE_DIGITS = 6;

function degreesOf(seconds: number, fitted: boolean) {
  const { joints } = unfinishedPoseAt(seconds, fitted);
  return {
    knee: toDegrees(joints.rightKneePitch),
    leftKnee: toDegrees(joints.leftKneePitch),
    neck: toDegrees(joints.neckPitch),
  };
}

describe('unfinished robot', () => {
  it('hangs on its fixture, head bowed, arms and feet hanging', () => {
    const { root, joints } = unfinishedPoseAt(0, false);
    expect(root).toEqual(UNFINISHED_ROOT);
    expect(toDegrees(joints.neckPitch)).toBeCloseTo(35, DEGREE_DIGITS);
    expect(toDegrees(joints.rightElbowPitch)).toBeCloseTo(10, DEGREE_DIGITS);
    expect(toDegrees(joints.leftElbowPitch)).toBeCloseTo(10, DEGREE_DIGITS);
    expect(toDegrees(joints.rightKneePitch)).toBeCloseTo(8, DEGREE_DIGITS);
    expect(toDegrees(joints.leftAnklePitch)).toBeCloseTo(-10, DEGREE_DIGITS);
    expect(toDegrees(joints.rightThumbBase)).toBeCloseTo(45, DEGREE_DIGITS);
  });

  it('flexes the new right knee to 55 degrees and back once it is fitted', () => {
    expect(degreesOf(FIT_KEYS.flexStart, true).knee).toBeCloseTo(8, DEGREE_DIGITS);
    expect(degreesOf(FIT_KEYS.flexPeak, true).knee).toBeCloseTo(55, DEGREE_DIGITS);
    expect(degreesOf(FIT_KEYS.flexEnd, true).knee).toBeCloseTo(8, DEGREE_DIGITS);
    expect(degreesOf(FIT_KEYS.flexPeak, true).leftKnee).toBeCloseTo(8, DEGREE_DIGITS);
  });

  it('lifts the head and lights the visor after the flex', () => {
    expect(degreesOf(FIT_KEYS.headLiftStart, true).neck).toBeCloseTo(35, DEGREE_DIGITS);
    expect(degreesOf(FIT_KEYS.headUp, true).neck).toBeCloseTo(-5, DEGREE_DIGITS);
    expect(visorLightAt(FIT_KEYS.headUp, true)).toBe(0);
    expect(visorLightAt(FIT_KEYS.lightOn, true)).toBe(1);
    expect(visorLightAt(CYCLE_SECONDS, true)).toBe(1);
  });

  it('stays still and dark when the part never went in', () => {
    [FIT_KEYS.flexPeak, FIT_KEYS.headUp, CYCLE_SECONDS].forEach((seconds) => {
      expect(degreesOf(seconds, false)).toEqual(degreesOf(0, false));
      expect(visorLightAt(seconds, false)).toBe(0);
    });
  });

  it('stays inside the joint limits all along', () => {
    Array.from({ length: SAMPLES }, (_, i) => i * SAMPLE_SECONDS).forEach((seconds) => {
      const { joints } = unfinishedPoseAt(seconds, true);
      JOINT_IDS.forEach((id) => {
        expect(joints[id]).toBeGreaterThanOrEqual(JOINT_SPECS[id].min);
        expect(joints[id]).toBeLessThanOrEqual(JOINT_SPECS[id].max);
      });
    });
  });
});
