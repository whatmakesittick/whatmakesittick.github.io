import { Quaternion } from 'three';
import { describe, expect, it } from 'vitest';
import { FIT_IDS } from '../../ids';
import type { Point } from '../../ids';
import { partInHand } from '../fit';
import { partPathAt } from '../partPath';
import { FIT_KEYS } from '../phases';
import { forwardKinematics } from '../skeleton';
import { basePose } from './body';
import { graspPoint, handOnPart, rightHandTargetAt } from './hand';
import { poseAt } from '.';

const MICRON = 1e-6;
const STEP = 0.05;
const MILLIMETRE = 0.001;

function handAt(seconds: number) {
  return forwardKinematics(poseAt(seconds, { fit: 'miss', gait: 'gen2', kneeBend: null }))
    .rightHand;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('right hand path', () => {
  it('runs from the reach to the withdraw only', () => {
    FIT_IDS.forEach((fit) => {
      expect(rightHandTargetAt(FIT_KEYS.reachStart - STEP, fit, 'gen2')).toBeNull();
      expect(rightHandTargetAt(FIT_KEYS.withdrawn, fit, 'flat')).toBeNull();
      expect(rightHandTargetAt(FIT_KEYS.reachStart, fit, 'gen2')).not.toBeNull();
    });
  });

  it('starts from the carrying hand and ends on the lowered hand', () => {
    const carry = handAt(FIT_KEYS.reachStart - MICRON);
    const start = rightHandTargetAt(FIT_KEYS.reachStart, 'clean', 'gen2');
    expect(start && distance(start.position, carry.position)).toBeLessThan(MILLIMETRE);
    const lowered = handAt(FIT_KEYS.withdrawn);
    const end = rightHandTargetAt(FIT_KEYS.withdrawn - MICRON, 'miss', 'gen2');
    expect(end && distance(end.position, lowered.position)).toBeLessThan(MILLIMETRE);
  });

  it('holds the part where the path puts it while seating', () => {
    FIT_IDS.forEach((fit) => {
      [FIT_KEYS.prePin, FIT_KEYS.upperSeated, FIT_KEYS.pressed].forEach((seconds) => {
        const part = partPathAt(seconds, fit);
        const hand = rightHandTargetAt(seconds, fit, 'gen2');
        expect(part && hand && distance(graspPoint(hand), part.position)).toBeLessThan(MICRON);
      });
    });
  });

  it('undoes the grip of the hand', () => {
    const hand = forwardKinematics(basePose(FIT_KEYS.crouched, 'gen2', null)).rightHand;
    const back = handOnPart(partInHand(hand));
    expect(distance(back.position, hand.position)).toBeLessThan(MICRON);
    const turn = new Quaternion(...back.quaternion);
    expect(turn.angleTo(new Quaternion(...hand.quaternion))).toBeLessThan(MICRON);
  });
});
