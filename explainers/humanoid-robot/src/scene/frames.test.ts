import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ANCHOR_IDS, REGION_IDS } from '../ids';
import type { RobotReading } from '../ids';
import { fitAt } from '../model/fit';
import { poseAt } from '../model/motion';
import { upperPinWorld } from '../model/partPath';
import { FIT_KEYS } from '../model/phases';
import { forwardKinematics } from '../model/skeleton';
import { unfinishedPoseAt } from '../model/unfinished';
import { anchorFrames, regionBox } from './frames';

const KNEE_REGION_HEIGHT_M = 0.42;

function reading(seconds: number): RobotReading {
  const choices = { fit: 'clean' as const, gait: 'gen2' as const, kneeBend: null };
  const pose = poseAt(seconds, choices);
  const skeleton = forwardKinematics(pose);
  const fit = fitAt(seconds, { fit: 'clean', grip: 'right' }, skeleton);
  const unfinished = unfinishedPoseAt(seconds, fit.fitted);
  return {
    skeleton,
    fit,
    unfinished: { pose: unfinished, skeleton: forwardKinematics(unfinished) },
  } as RobotReading;
}

describe('frames', () => {
  it('puts the bay anchor on the upper pin and the feet anchor on the floor', () => {
    const frames = anchorFrames(reading(FIT_KEYS.upperSeated));
    expect(Object.keys(frames).sort()).toEqual([...ANCHOR_IDS].sort());
    expect(frames.bay.position).toEqual(upperPinWorld());
    expect(frames.feet.position[1]).toBe(0);
  });

  it('gives every region some room and the knee region 0.42 m of height', () => {
    const at = reading(FIT_KEYS.crouched);
    REGION_IDS.forEach((id) => expect(regionBox(id, at).isEmpty()).toBe(false));
    const knee = regionBox('rightKnee', at).getSize(new Vector3());
    expect(knee.y).toBeCloseTo(KNEE_REGION_HEIGHT_M, 9);
  });
});
