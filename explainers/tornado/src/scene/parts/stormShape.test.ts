import { describe, expect, it } from 'vitest';
import { STORM_BOX } from '../constants';
import { LOBES } from '../shaders/bakeShader';
import { MATURE, funnelTipM, funnelTopM } from './skyState';
import { leanOf, stormLobes } from './stormShape';

describe('stormLobes', () => {
  it('fills the same towers every time and never more than the shader holds', () => {
    const lobes = stormLobes(MATURE.storm);
    expect(lobes).toEqual(stormLobes(MATURE.storm));
    expect(lobes.length).toBeLessThanOrEqual(LOBES);
  });

  it('keeps every lobe inside the box of the storm', () => {
    const { from, size } = STORM_BOX;
    stormLobes(MATURE.storm).forEach(([x, y, z, radius]) =>
      [x, y, z].forEach((at, axis) => {
        expect(at + radius).toBeLessThan(from[axis] + size[axis]);
        if (axis !== 1) expect(at - radius).toBeGreaterThan(from[axis]);
      }),
    );
  });

  it('leans and grows its row of towers only when the wind rises with height', () => {
    const weak = { ...MATURE.storm, shearMs: 8 };
    expect(leanOf(weak)).toBeLessThan(leanOf(MATURE.storm) / 4);
    const flank = (storm: typeof weak) => stormLobes(storm)[40][3];
    expect(flank(weak)).toBe(0);
    expect(flank(MATURE.storm)).toBeGreaterThan(400);
  });
});

describe('the funnel', () => {
  const reaching = (reach: number) => ({ ...MATURE, funnel: { ...MATURE.funnel, reach } });

  it('hangs at the wall cloud before it starts and ends below the ground when it touches', () => {
    expect(funnelTipM(reaching(0))).toBe(funnelTopM(MATURE));
    expect(funnelTipM(reaching(1))).toBeLessThan(0);
  });
});
