import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Point, SegmentId, SegmentTransform, Side, SkeletonTransforms } from '../../../ids';
import { SEGMENTS } from '../../../model/skeleton';

export const DIGITS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const;
export const HAND_BONE = 0;

const MIRROR = new Matrix4().makeScale(-1, 1, 1);
const rotation = new Quaternion();
const position = new Vector3();
const unitScale = new Vector3(1, 1, 1);
const baseInverse = new Matrix4();

export function digitBone(digit: number, phalanx: number): number {
  return 1 + digit * 3 + phalanx;
}

export function phalanxOf(digit: number, phalanx: number): { offset: Point; length: number } {
  const id = `right${DIGITS[digit]}${phalanx + 1}`;
  const { offset, end } = SEGMENTS.find((spec) => spec.id === id) ?? SEGMENTS[0];
  return { offset, length: Math.hypot(...end) };
}

export function handSegments(side: Side): SegmentId[] {
  const digits = DIGITS.flatMap((digit) => [1, 2, 3].map((n) => `${side}${digit}${n}`));
  return [`${side}Hand`, ...digits] as SegmentId[];
}

function worldMatrix({ position: at, quaternion }: SegmentTransform, out: Matrix4): Matrix4 {
  return out.compose(position.set(...at), rotation.set(...quaternion), unitScale);
}

export function relativeMatrices(
  skeleton: SkeletonTransforms,
  side: Side,
  base: SegmentId,
  ids: readonly SegmentId[],
  out: Matrix4[],
): void {
  worldMatrix(skeleton[base], baseInverse).invert();
  ids.forEach((id, i) => {
    const matrix = worldMatrix(skeleton[id], out[i]).premultiply(baseInverse);
    if (side === 'left') matrix.premultiply(MIRROR).multiply(MIRROR);
  });
}
