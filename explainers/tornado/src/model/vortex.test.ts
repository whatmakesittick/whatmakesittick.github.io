import { describe, expect, it } from 'vitest';
import { kmhOf } from './scale';
import {
  DAY_SWIRL,
  RING_RANGE,
  SWIRL_RANGE,
  ringAt,
  ringOfSlider,
  swirlKindOf,
  swirlShape,
  windAround,
} from './vortex';

describe('the ring of air', () => {
  it('speeds up from 51 to 223 km/h while it is drawn in', () => {
    const [wide, narrow] = [RING_RANGE.max, RING_RANGE.min].map(ringAt);
    expect(Math.round(kmhOf(wide.speedMs))).toBe(51);
    expect(Math.round(kmhOf(narrow.speedMs))).toBe(223);
    expect(Math.round(wide.turnSeconds / 60)).toBe(7);
    expect(Math.round(narrow.turnSeconds)).toBe(23);
  });

  it('is stretched to the cloud base without losing air', () => {
    const volume = ({ radiusM, highM }: ReturnType<typeof ringAt>) => radiusM ** 2 * highM;
    expect(volume(ringAt(1000))).toBeCloseTo(volume(ringAt(230)), 3);
    expect(ringAt(230).highM).toBe(1000);
  });

  it('is narrowest at the right end of the slider', () => {
    expect([RING_RANGE.min, RING_RANGE.max].map(ringOfSlider)).toEqual([1000, 230]);
  });
});

describe('the vortex', () => {
  it('blows strongest at its ring and calms down on both sides', () => {
    expect(windAround(200, 200, 60)).toBe(60);
    expect(windAround(0, 200, 60)).toBe(0);
    expect(windAround(100, 200, 60)).toBeLessThan(60);
    expect(windAround(900, 200, 60)).toBeLessThan(30);
  });

  it('keeps the shape of that day at its own place on the slider', () => {
    expect(swirlShape(DAY_SWIRL)).toMatchObject({ foot: 1, head: 1, ring: 1, split: 0 });
    expect(swirlKindOf(DAY_SWIRL)).toBe('hollow');
    expect([0, 100].map(swirlKindOf)).toEqual(['thin', 'several']);
  });

  it('grows, hollows out and breaks up without a jump', () => {
    for (let swirl = SWIRL_RANGE.min; swirl < SWIRL_RANGE.max; swirl += 1) {
      const [now, next] = [swirlShape(swirl), swirlShape(swirl + 1)];
      (['foot', 'ring', 'hollow', 'sinking', 'split'] as const).forEach((key) => {
        expect(next[key]).toBeGreaterThan(now[key] - 1e-9);
        expect(next[key] - now[key]).toBeLessThan(0.09);
      });
      if (next.vortices !== now.vortices) expect(next.split).toBeLessThan(0.05);
    }
  });
});
