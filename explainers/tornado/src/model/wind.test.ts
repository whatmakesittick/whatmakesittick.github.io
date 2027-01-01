import { describe, expect, it } from 'vitest';
import { toDegrees, wrapAngle } from '@core/math';
import { DAY_SHEAR_MS, SHEAR_RANGE, SHEAR_TOP_M, windAt, windLadder } from './wind';

function shearOf(shearMs: number): number {
  const [low, high] = [windAt(0, shearMs), windAt(SHEAR_TOP_M, shearMs)];
  return Math.hypot(high[0] - low[0], high[1] - low[1]);
}

describe('wind with height', () => {
  it('differs by what the slider says between the ground and 6 km', () => {
    for (let shear = SHEAR_RANGE.min; shear <= SHEAR_RANGE.max; shear += SHEAR_RANGE.step)
      expect(Math.abs(shearOf(shear) - shear)).toBeLessThan(1);
  });

  it('matches the balloon of that afternoon', () => {
    const speeds = [1000, 6000, 8000, 11_000].map((heightM) =>
      Math.hypot(...windAt(heightM, DAY_SHEAR_MS)),
    );
    expect(speeds).toEqual([10, 29, 34, 40]);
  });

  it('turns clockwise and grows with height', () => {
    const arrows = windLadder(DAY_SHEAR_MS).slice(1);
    arrows.slice(1).forEach(({ along, speedMs }, at) => {
      const before = arrows[at].along;
      const turn = Math.atan2(along[1], along[0]) - Math.atan2(before[1], before[0]);
      expect(toDegrees(wrapAngle(turn))).toBeGreaterThanOrEqual(0);
      expect(speedMs).toBeGreaterThan(arrows[at].speedMs - 0.5);
    });
  });
});
