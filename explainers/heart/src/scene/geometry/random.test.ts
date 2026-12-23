import { describe, expect, it } from 'vitest';
import { seededRandom } from '@core/random';
import { inDisc } from './random';

describe('random points', () => {
  it('stay in the unit disc', () => {
    const random = seededRandom(3);
    for (let step = 0; step < 500; step += 1)
      expect(Math.hypot(...inDisc(random))).toBeLessThanOrEqual(1);
  });
});
