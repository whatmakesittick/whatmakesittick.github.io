import { Quaternion, Vector3 } from 'three';
import { smoothstep } from '@core/math';
import type { Key } from '@core/rig/curve';
import type { Point, Quat } from '../../ids';

export function easedKeys(keys: readonly Key<number>[], seconds: number): number {
  const next = keys.findIndex(([at]) => seconds < at);
  if (next === 0) return keys[0][1];
  if (next === -1) return keys[keys.length - 1][1];
  const [fromAt, from] = keys[next - 1];
  const [toAt, to] = keys[next];
  return from + (to - from) * smoothstep(seconds, fromAt, toAt);
}

export function blendNumber(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

export function blendPoint(from: Point, to: Point, share: number): Point {
  return [
    blendNumber(from[0], to[0], share),
    blendNumber(from[1], to[1], share),
    blendNumber(from[2], to[2], share),
  ];
}

export function blendQuat(from: Quat, to: Quat, share: number): Quat {
  const { x, y, z, w } = new Quaternion(...from).slerp(new Quaternion(...to), share);
  return [x, y, z, w];
}

export function directionTo(from: Point, to: Point): Point {
  return new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize().toArray();
}
