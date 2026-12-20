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

const MICRON = 1e-6;
const STEP = 0.05;

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('right hand path', () => {
  it('runs from the reach to the withdraw only', () => {
    FIT_IDS.forEach((fit) => {
      expect(rightHandTargetAt(FIT_KEYS.reachStart - STEP, fit)).toBeNull();
      expect(rightHandTargetAt(FIT_KEYS.withdrawn, fit)).toBeNull();
      expect(rightHandTargetAt(FIT_KEYS.reachStart, fit)).not.toBeNull();
    });
  });

  it('starts from the carrying hand and ends on the hanging hand', () => {
    const carry = forwardKinematics(basePose(FIT_KEYS.reachStart, 'gen2', null)).rightHand;
    const start = rightHandTargetAt(FIT_KEYS.reachStart, 'clean');
    expect(start && distance(start.position, carry.position)).toBeLessThan(MICRON);
    const hanging = forwardKinematics(basePose(FIT_KEYS.withdrawn, 'gen2', null)).rightHand;
    const end = rightHandTargetAt(FIT_KEYS.withdrawn - MICRON, 'miss');
    expect(end && distance(end.position, hanging.position)).toBeLessThan(MICRON);
  });

  it('holds the part where the path puts it while seating', () => {
    FIT_IDS.forEach((fit) => {
      [FIT_KEYS.prePin, FIT_KEYS.upperSeated, FIT_KEYS.pressed].forEach((seconds) => {
        const part = partPathAt(seconds, fit);
        const hand = rightHandTargetAt(seconds, fit);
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
