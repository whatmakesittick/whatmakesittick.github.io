import { smoothstep, toRadians } from '@core/math';
import type { Side } from '../../ids';
import { FIT_KEYS } from '../phases';
import type { JointAngles } from './legs';
import { blendNumber } from './keys';

type Curls = readonly [base: number, mid: number, tip: number];

interface HandShape {
  readonly fingers: Curls;
  readonly thumbSwing: number;
  readonly thumb: Curls;
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'] as const;
const CURLS = ['Base', 'Mid', 'Tip'] as const;

const RELAXED: HandShape = {
  fingers: [toRadians(10), toRadians(15), toRadians(10)],
  thumbSwing: toRadians(10),
  thumb: [toRadians(45), toRadians(10), toRadians(5)],
};

const GRIPPING: HandShape = {
  fingers: [toRadians(55), toRadians(85), toRadians(60)],
  thumbSwing: toRadians(60),
  thumb: [toRadians(25), toRadians(30), toRadians(25)],
};

export function gripShare(seconds: number): number {
  return 1 - smoothstep(seconds, FIT_KEYS.pressed, FIT_KEYS.fingersOpen);
}

function handJoints(side: Side, share: number): JointAngles {
  const curl = (from: Curls, to: Curls, i: number) => blendNumber(from[i], to[i], share);
  return Object.fromEntries([
    [`${side}ThumbSwing`, blendNumber(RELAXED.thumbSwing, GRIPPING.thumbSwing, share)],
    ...CURLS.map((name, i) => [`${side}Thumb${name}`, curl(RELAXED.thumb, GRIPPING.thumb, i)]),
    ...FINGERS.flatMap((finger) =>
      CURLS.map((name, i) => [
        `${side}${finger}${name}`,
        curl(RELAXED.fingers, GRIPPING.fingers, i),
      ]),
    ),
  ]);
}

export function fingerJoints(seconds: number): JointAngles {
  return { ...handJoints('right', gripShare(seconds)), ...handJoints('left', 0) };
}
