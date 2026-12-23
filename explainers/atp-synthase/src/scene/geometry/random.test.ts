import { describe, expect, it } from 'vitest';
import { seededRandom } from '@core/random';
import { between } from './random';

const DRAWS = 1000;

describe('random numbers', () => {
  it('draws between two bounds', () => {
    const random = seededRandom(3);
    for (let draw = 0; draw < DRAWS; draw += 1) {
      const value = between(random, -2, 5);
      expect(value).toBeGreaterThanOrEqual(-2);
      expect(value).toBeLessThan(5);
    }
  });
});
