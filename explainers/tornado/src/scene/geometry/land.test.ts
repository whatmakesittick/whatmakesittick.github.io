import { describe, expect, it } from 'vitest';
import { landAt, landGeometry } from './land';

describe('the land', () => {
  it('stays gentle near the tornado, so that the foot is in sight', () => {
    for (let x = -2000; x <= 2000; x += 250)
      for (let z = -2000; z <= 2500; z += 250) expect(Math.abs(landAt(x, z))).toBeLessThan(5);
  });

  it('lies flat until the shader lifts it', () => {
    const heights = landGeometry(40).getAttribute('position');
    for (let at = 0; at < heights.count; at += 97) expect(heights.getY(at)).toBe(0);
  });
});
