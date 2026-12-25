import { describe, expect, it } from 'vitest';
import { ARGO_DEEPEST_M, ARGO_REST_M, argoDepth, readKit, satelliteX } from './kit';
import { SLAB } from './layout';

const CYCLE = 2;

function depths(): number[] {
  return Array.from({ length: 101 }, (_, index) => argoDepth((index / 100) * CYCLE));
}

describe('kit', () => {
  it('rests at 1,000 m, dives to 2,000 m and comes back up', () => {
    const cycle = depths();
    expect(cycle[0]).toBe(0);
    expect(cycle[40]).toBe(ARGO_REST_M);
    expect(Math.max(...cycle)).toBeCloseTo(ARGO_DEEPEST_M);
    expect(cycle[100]).toBe(0);
  });

  it('passes the satellite over the whole ocean', () => {
    expect(satelliteX(2)).toBeLessThan(SLAB.west);
    expect(satelliteX(1.99)).toBeGreaterThan(SLAB.east);
  });

  it('has the satellite over the water when the last chapter opens', () => {
    expect(satelliteX(12)).toBeGreaterThan(-8);
    expect(satelliteX(12)).toBeLessThan(0);
  });

  it('writes into the reading it is given', () => {
    const target = { argoDepthM: 0, satelliteX: 0 };
    expect(readKit(1, target)).toBe(target);
    expect(target).toEqual(readKit(1));
  });
});
