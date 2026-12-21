import { smoothstep, toRadians } from '@core/math';
import type { Side } from '../../ids';
import { FIT_KEYS } from '../phases';
import { blendNumber } from './keys';
import type { JointAngles } from './legs';

type Curls = readonly [base: number, mid: number, tip: number];
type FingerCurls = readonly [index: Curls, middle: Curls, ring: Curls, little: Curls];

interface HandShape {
  readonly fingers: FingerCurls;
  readonly thumbSwing: number;
  readonly thumb: Curls;
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'] as const;
const CURLS = ['Base', 'Mid', 'Tip'] as const;

function degrees(base: number, mid: number, tip: number): Curls {
  return [toRadians(base), toRadians(mid), toRadians(tip)];
}

function alike(curls: Curls): FingerCurls {
  return [curls, curls, curls, curls];
}

const RELAXED: HandShape = {
  fingers: alike(degrees(10, 15, 10)),
  thumbSwing: toRadians(10),
  thumb: degrees(45, 10, 5),
};

const GRIPPING: HandShape = {
  fingers: [degrees(53, 54, 10), degrees(53, 63, 7), degrees(53.5, 58.5, 7), degrees(55, 38, 11)],
  thumbSwing: toRadians(60),
  thumb: degrees(12, 39, 48),
};

const OPEN: HandShape = {
  fingers: alike([0, 0, 0]),
  thumbSwing: toRadians(5),
  thumb: degrees(30, 5, 5),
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
  const [index, middle, ring, little] = from.fingers.map((one, i) => curls(one, to.fingers[i]));
  return {
    fingers: [index, middle, ring, little],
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
    ...FINGERS.flatMap((finger, f) =>
      CURLS.map((name, i) => [`${side}${finger}${name}`, shape.fingers[f][i]]),
    ),
  ]);
}

export function fingerJoints(seconds: number): JointAngles {
  return { ...handJoints('right', rightHandShape(seconds)), ...handJoints('left', RELAXED) };
}
