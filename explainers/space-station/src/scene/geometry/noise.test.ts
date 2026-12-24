import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { noiseAt, noiseTile } from './noise';

const SIZE = 64;
const SAMPLES = Array.from({ length: 40 }, (_, i) => i / 40);

describe('tiling noise', () => {
  const tile = runNow(noiseTile(SIZE, { seed: 3, periodU: 6, periodV: 4, octaves: 3 }));

  it('repeats at the edge of the tile', () => {
    SAMPLES.forEach((t) => {
      expect(noiseAt(tile, 0, t)).toBeCloseTo(noiseAt(tile, 1, t), 6);
      expect(noiseAt(tile, t, 0)).toBeCloseTo(noiseAt(tile, t, 1), 6);
    });
  });

  it('has no step where the tile meets itself', () => {
    const jump = (from: number, to: number): number =>
      Math.abs(tile.values[from] - tile.values[to]);
    const across = SAMPLES.map((_, row) => jump(row * SIZE, row * SIZE + SIZE - 1));
    const within = SAMPLES.map((_, row) => jump(row * SIZE + 20, row * SIZE + 21));
    expect(Math.max(...across)).toBeLessThan(Math.max(...within) * 3);
  });

  it('stays inside its range and is not flat', () => {
    const values = [...tile.values];
    expect(Math.max(...values.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.5);
  });

  it('gives the texel itself at the middle of a texel', () => {
    expect(noiseAt(tile, 5.5 / SIZE, 9.5 / SIZE)).toBeCloseTo(tile.values[9 * SIZE + 5], 6);
  });
});
