import { describe, expect, it } from 'vitest';
import { noisePixels } from './noise';

const CHANNELS = 2;
const STEEPEST_STEP = 60;

describe('noise tile', () => {
  const pixels = noisePixels();
  const size = Math.sqrt(pixels.length / CHANNELS);
  const at = (column: number, row: number) => pixels[(row * size + column) * CHANNELS];

  it('wraps without a seam', () => {
    for (let index = 0; index < size; index += 1) {
      expect(Math.abs(at(0, index) - at(size - 1, index))).toBeLessThan(STEEPEST_STEP);
      expect(Math.abs(at(index, 0) - at(index, size - 1))).toBeLessThan(STEEPEST_STEP);
    }
  });

  it('varies around the middle', () => {
    const billows = pixels.filter((_, index) => index % CHANNELS === 0);
    expect(Math.min(...billows)).toBeLessThan(60);
    expect(Math.max(...billows)).toBeGreaterThan(160);
  });
});
