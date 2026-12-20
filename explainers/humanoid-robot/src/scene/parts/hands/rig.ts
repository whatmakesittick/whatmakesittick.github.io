import { Matrix4, Quaternion, Vector3 } from 'three';
import type { SegmentId, SegmentTransform, Side, SkeletonTransforms } from '../../../ids';
import { SEGMENTS } from '../../../model/skeleton';
import type { Point } from '../../../ids';

export const DIGITS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const;
export type Digit = (typeof DIGITS)[number];
export const PHALANX_COUNT = 3;
export const DIGIT_SEGMENT_COUNT = DIGITS.length * PHALANX_COUNT;
export const HAND_BONE = 0;

const MIRROR = new Matrix4().makeScale(-1, 1, 1);
const SEGMENT_BY_ID = new Map(SEGMENTS.map((spec) => [spec.id, spec]));
const scratchQuaternion = new Quaternion();
const scratchPosition = new Vector3();
const unitScale = new Vector3(1, 1, 1);
const baseInverse = new Matrix4();

export function digitBone(digit: number, phalanx: number): number {
  return 1 + digit * PHALANX_COUNT + phalanx;
}

export function rightSegment(name: string): SegmentId {
  return `right${name}` as SegmentId;
}

export function handSegments(side: Side): SegmentId[] {
  const digits = DIGITS.flatMap((digit) =>
    [1, 2, 3].map((n) => `${side}${digit}${n}` as SegmentId),
  );
  return [`${side}Hand` as SegmentId, ...digits];
}

export function segmentEnd(id: SegmentId): Point {
  return SEGMENT_BY_ID.get(id)?.end ?? [0, 0, 0];
}

export function segmentOffset(id: SegmentId): Point {
  return SEGMENT_BY_ID.get(id)?.offset ?? [0, 0, 0];
}

function worldMatrix({ position, quaternion }: SegmentTransform, out: Matrix4): Matrix4 {
  scratchQuaternion.set(...quaternion);
  scratchPosition.set(...position);
  return out.compose(scratchPosition, scratchQuaternion, unitScale);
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
