import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Quat } from '../../ids';
import { blendNumber, blendPoint, blendQuat, easedKeys } from './keys';

const KEYS = [
  [1, 0],
  [2, 10],
  [4, 10],
  [5, -2],
] as const;
const TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
const QUARTER: Quat = [TURN.x, TURN.y, TURN.z, TURN.w];

describe('keys', () => {
  it('holds before the first key and after the last', () => {
    expect(easedKeys(KEYS, 0)).toBe(0);
    expect(easedKeys(KEYS, 6)).toBe(-2);
  });

  it('eases between keys and holds where two keys agree', () => {
    expect(easedKeys(KEYS, 1.5)).toBeCloseTo(5, 9);
    expect(easedKeys(KEYS, 3)).toBe(10);
    expect(easedKeys(KEYS, 2)).toBe(10);
    expect(easedKeys(KEYS, 4.5)).toBeCloseTo(4, 9);
  });

  it('blends numbers, points and turns', () => {
    expect(blendNumber(2, 4, 0.25)).toBe(2.5);
    expect(blendPoint([0, 0, 0], [2, 4, -2], 0.5)).toEqual([1, 2, -1]);
    const half = new Quaternion(...blendQuat([0, 0, 0, 1], QUARTER, 0.5));
    expect(half.angleTo(new Quaternion())).toBeCloseTo(Math.PI / 4, 9);
  });
});
