import { smoothstep, toRadians } from '@core/math';
import type { Side } from '../../ids';
import { FIT_KEYS } from '../phases';
import { blendNumber } from './keys';
import type { JointAngles } from './legs';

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
  fingers: [toRadians(54), toRadians(46), toRadians(32)],
  thumbSwing: toRadians(60),
  thumb: [toRadians(25), toRadians(30), toRadians(25)],
};

const OPEN: HandShape = {
  fingers: [0, 0, 0],
  thumbSwing: toRadians(5),
  thumb: [toRadians(30), toRadians(5), toRadians(5)],
};

const OPEN_FROM_SECONDS = FIT_KEYS.pressed + 0.2;

export function releaseShare(seconds: number): number {
  return (seconds - FIT_KEYS.pressed) / (FIT_KEYS.fingersOpen - FIT_KEYS.pressed);
}

export function gripShare(seconds: number): number {
  return 1 - smoothstep(seconds, OPEN_FROM_SECONDS, FIT_KEYS.fingersOpen);
}

function relaxShare(seconds: number): number {
  return smoothstep(seconds, FIT_KEYS.fingersOpen, FIT_KEYS.withdrawn);
}

function between(from: HandShape, to: HandShape, share: number): HandShape {
  const curls = (a: Curls, b: Curls): Curls => [
    blendNumber(a[0], b[0], share),
    blendNumber(a[1], b[1], share),
    blendNumber(a[2], b[2], share),
  ];
  return {
    fingers: curls(from.fingers, to.fingers),
    thumbSwing: blendNumber(from.thumbSwing, to.thumbSwing, share),
    thumb: curls(from.thumb, to.thumb),
  };
}

export function rightHandShape(seconds: number): HandShape {
  if (seconds < FIT_KEYS.fingersOpen) return between(OPEN, GRIPPING, gripShare(seconds));
  return between(OPEN, RELAXED, relaxShare(seconds));
}

function handJoints(side: Side, shape: HandShape): JointAngles {
  return Object.fromEntries([
    [`${side}ThumbSwing`, shape.thumbSwing],
    ...CURLS.map((name, i) => [`${side}Thumb${name}`, shape.thumb[i]]),
    ...FINGERS.flatMap((finger) =>
      CURLS.map((name, i) => [`${side}${finger}${name}`, shape.fingers[i]]),
    ),
  ]);
}

export function fingerJoints(seconds: number): JointAngles {
  return { ...handJoints('right', rightHandShape(seconds)), ...handJoints('left', RELAXED) };
}
