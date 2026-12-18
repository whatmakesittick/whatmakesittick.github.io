import { describe, expect, it } from 'vitest';
import { clampMachineCamera, clampShaftCamera, rimSpeedKmh, toBar } from './scale';

describe('scale', () => {
  it('converts units', () => {
    expect(toBar(1013.4)).toBeCloseTo(10.134, 6);
    expect(rimSpeedKmh(1.8, 15.4)).toBeCloseTo(5.23, 2);
  });

  it('keeps cameras in the open air', () => {
    expect(clampMachineCamera('section', [-3, -8, -20])).toEqual([0.5, -4.2, -20]);
    expect(clampMachineCamera('face', [-3, -8, 20])).toEqual([-3, -8, 20]);
    const box = { minX: -11, maxX: 11, floorY: -8.5, groundY: 19.7, nearZ: 0 };
    expect(clampShaftCamera(box, [3, -10, 30])).toEqual([3, -8.2, 30]);
    expect(clampShaftCamera(box, [20, 19, 30])).toEqual([20, 20, 30]);
    expect(clampShaftCamera(box, [20, 0, 30])).toEqual([10.4, 0, 30]);
    expect(clampShaftCamera(box, [-20, -10, 30])).toEqual([-10.4, -8.2, 30]);
  });
});
