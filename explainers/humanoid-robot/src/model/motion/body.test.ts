import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { JOINT_IDS } from '../../ids';
import { FIT_KEYS } from '../phases';
import { JOINT_SPECS } from '../skeleton';
import { basePose, bodyAt } from './body';
import { stationZ } from './root';

const BENDS_DEG = [0, 30, 60, 90, 110];
const MID_WALK_SECONDS = 4.2;

describe('body', () => {
  it('builds a full pose with the right arm carrying until the reach', () => {
    const walking = basePose(MID_WALK_SECONDS, 'gen2', null);
    expect(Object.keys(walking.joints).sort()).toEqual([...JOINT_IDS].sort());
    expect(walking.joints.rightElbowPitch).toBeCloseTo(toRadians(20), 9);
    const reaching = basePose(FIT_KEYS.reachStart, 'gen2', null);
    expect(reaching.joints.rightElbowPitch).toBeCloseTo(toRadians(10), 9);
  });

  it('bends both knees in place with the hips and ankles inside their limits', () => {
    BENDS_DEG.forEach((bend) => {
      const { root, legs } = bodyAt(MID_WALK_SECONDS, 'flat', toRadians(bend));
      expect(legs.rightKneePitch).toBeCloseTo(toRadians(bend), 9);
      expect(legs.leftKneePitch).toBeCloseTo(toRadians(bend), 9);
      (['rightHipPitch', 'rightAnklePitch'] as const).forEach((id) => {
        expect(legs[id]).toBeLessThanOrEqual(JOINT_SPECS[id].max);
        expect(legs[id]).toBeGreaterThanOrEqual(JOINT_SPECS[id].min);
      });
      expect(root.position[2]).toBeLessThanOrEqual(stationZ(MID_WALK_SECONDS));
    });
  });
});
