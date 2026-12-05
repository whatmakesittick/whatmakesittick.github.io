import { describe, expect, it } from 'vitest';
import { DEPTH_MARK_IDS, depthMarkM, secondsAtDepth, unitsAtDepth } from './marks';
import { depthAt } from './profile';
import { deepestSeconds } from './moments';
import { unitsAtSeconds } from './timeMap';

describe('depth marks', () => {
  it('finds the first moment she reaches each mark', () => {
    for (const id of DEPTH_MARK_IDS) {
      const depth = depthMarkM(id);
      const seconds = secondsAtDepth(depth);
      expect(depthAt(seconds)).toBeCloseTo(depth, 1);
      expect(depthAt(seconds - 5)).toBeLessThan(depth);
    }
  });

  it('puts the free dive in the descent and the deepest mark at the deepest second', () => {
    expect(unitsAtDepth(depthMarkM('freediver'))).toBeLessThan(400);
    expect(secondsAtDepth(depthMarkM('deepest'))).toBeCloseTo(deepestSeconds(), 0);
    expect(unitsAtDepth(depthMarkM('deepest'))).toBeCloseTo(unitsAtSeconds(deepestSeconds()), 0);
  });

  it('orders the marks by depth', () => {
    expect(depthMarkM('freediver')).toBeLessThan(depthMarkM('tower'));
    expect(depthMarkM('tower')).toBeLessThan(depthMarkM('deepest'));
  });
});
