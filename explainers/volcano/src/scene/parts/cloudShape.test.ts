import { describe, expect, it } from 'vitest';
import { cloudRoom } from './cloudShape';
import type { CloudShape } from './cloudShape';

const SHAPE: CloudShape = {
  from: [-55, 380, -35],
  foot: [15, -76],
  span: [-20, 150],
  startM: 60,
  topM: 3200,
  growth: 0.24,
  bend: 0.5,
  cap: null,
};
const ASH = { amount: 0.01, fromM: 170, reachM: 430, wideM: 50 };
const DUST = { amount: 1, fromM: 90, reachM: 620, highM: 95, wideM: 75 };
const SOUTHWEST = [-Math.SQRT1_2, Math.SQRT1_2] as const;

describe('cloud room', () => {
  it('holds the bent top of the cloud', () => {
    const { low, high } = cloudRoom(SHAPE, { ash: ASH, dust: DUST }, SOUTHWEST);
    const lean = SHAPE.bend * SHAPE.topM * Math.SQRT1_2;
    expect(low[0]).toBeLessThan(SHAPE.from[0] - lean);
    expect(high[2]).toBeGreaterThan(SHAPE.from[2] + lean);
    expect(high[1]).toBeGreaterThan(SHAPE.from[1] + SHAPE.topM);
  });

  it('holds an umbrella on every side', () => {
    const cap = { atM: 24_000, thickM: 3000, spreadM: 20_000, settled: 1 };
    const shape = { ...SHAPE, topM: cap.atM, bend: 0, cap };
    const { low, high } = cloudRoom(shape, { ash: ASH, dust: DUST }, SOUTHWEST);
    expect(Math.max(low[0], low[2])).toBeLessThan(-cap.spreadM);
    expect(Math.min(high[0], high[2])).toBeGreaterThan(cap.spreadM);
    expect(high[1]).toBeGreaterThan(cap.atM + cap.thickM);
  });

  it('leaves no room for ash and dust that are switched off', () => {
    const wide = { ...ASH, reachM: 90_000 };
    const on = cloudRoom(SHAPE, { ash: wide, dust: DUST }, SOUTHWEST);
    const off = cloudRoom(SHAPE, { ash: { ...wide, amount: 0 }, dust: DUST }, SOUTHWEST);
    expect(off.high[2]).toBeLessThan(on.high[2]);
  });
});
