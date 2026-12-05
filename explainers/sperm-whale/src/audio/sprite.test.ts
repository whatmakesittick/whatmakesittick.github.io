import { describe, expect, it } from 'vitest';
import {
  SLICE_COUNT,
  SLICE_ROTATION,
  SLICE_SECONDS,
  sliceAt,
  sliceOffsetS,
  soundUrl,
} from './sprite';

describe('sprite', () => {
  it('walks the rotation and wraps', () => {
    const picked = Array.from({ length: 8 }, (_, position) => sliceAt(position));
    expect(picked).toEqual([0, 1, 2, 3, 2, 1, 0, 1]);
  });

  it('only uses slices that exist', () => {
    expect(Math.max(...SLICE_ROTATION)).toBe(SLICE_COUNT - 1);
  });

  it('maps a slice to its start offset', () => {
    expect(sliceOffsetS(3)).toBeCloseTo(3 * SLICE_SECONDS);
  });

  it('builds the asset url from the base', () => {
    expect(soundUrl('buzz', '/base/')).toBe('/base/sperm-whale/sound/buzz.mp3');
  });
});
