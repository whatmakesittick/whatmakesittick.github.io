import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { GAIT_IDS, SIDE_IDS } from '../../ids';
import { FOOTFALLS } from '../layout';
import { CROUCH_KNEE_DEG, CYCLE_SECONDS, FIT_KEYS, STEP_LENGTH_M, STEP_SECONDS } from '../phases';
import { footAt } from './feet';
import { legJoints } from './legs';
import { HIP_HALF_SPAN_M, LEG_REACH_M } from './limbs';
import { CROUCH_BACK_M, LEAN_RAD, STAND_HEIGHT_M, rootAt, stationZ, walkPelvisZ } from './root';

const SAMPLE_SECONDS = 0.05;
const MAX_LEAN_RAD = toRadians(15);
const REACH_SLACK_M = 1e-9;
const WALK_SAMPLES = [1, 3.5, 7];

function samples(): number[] {
  return Array.from(
    { length: Math.round(CYCLE_SECONDS / SAMPLE_SECONDS) + 1 },
    (_, i) => i * SAMPLE_SECONDS,
  );
}

describe('root', () => {
  it('walks the pelvis at 0.57 m/s from midway between the first two footfalls', () => {
    expect(walkPelvisZ(0)).toBeCloseTo((FOOTFALLS[0].ankle[2] + FOOTFALLS[1].ankle[2]) / 2, 9);
    WALK_SAMPLES.forEach((at) =>
      expect(walkPelvisZ(at + 1) - walkPelvisZ(at)).toBeCloseTo(STEP_LENGTH_M / STEP_SECONDS, 9),
    );
    expect(walkPelvisZ(FIT_KEYS.settleStart)).toBeCloseTo(0, 9);
  });

  it('crouches to 40 degree knees with a lean, then stands back 0.3 m', () => {
    const crouched = rootAt(FIT_KEYS.crouched, 'gen2');
    expect(crouched.pitch).toBeCloseTo(LEAN_RAD, 9);
    expect(crouched.position[2]).toBeCloseTo(CROUCH_BACK_M, 9);
    const knee = legJoints(
      'right',
      crouched,
      footAt('right', FIT_KEYS.crouched).ankle,
    ).rightKneePitch;
    expect(knee).toBeCloseTo(toRadians(CROUCH_KNEE_DEG), 6);
    const stood = rootAt(FIT_KEYS.stood, 'flat');
    expect(stood.position[1]).toBeCloseTo(STAND_HEIGHT_M, 9);
    expect(stood.position[2]).toBeCloseTo(stationZ(FIT_KEYS.stood), 9);
    expect(stood.pitch).toBe(0);
  });

  it('keeps both legs within reach and the lean under 15 degrees', () => {
    GAIT_IDS.forEach((gait) =>
      samples().forEach((at) => {
        const root = rootAt(at, gait);
        expect(root.pitch).toBeLessThanOrEqual(MAX_LEAN_RAD);
        SIDE_IDS.forEach((side) => {
          const [x, y, z] = footAt(side, at).ankle;
          const hipX = root.position[0] + (side === 'right' ? -HIP_HALF_SPAN_M : HIP_HALF_SPAN_M);
          const reach = Math.hypot(x - hipX, y - root.position[1], z - root.position[2]);
          expect(reach).toBeLessThanOrEqual(LEG_REACH_M + REACH_SLACK_M);
        });
      }),
    );
  });

  it('walks lower in the flat gait', () => {
    WALK_SAMPLES.forEach((at) =>
      expect(rootAt(at, 'flat').position[1]).toBeLessThanOrEqual(rootAt(at, 'gen2').position[1]),
    );
  });
});
