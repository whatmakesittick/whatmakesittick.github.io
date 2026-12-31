import { describe, expect, it } from 'vitest';
import { PATCH_ARC, arcsAt, burstAt } from '../../model';
import { FORMS } from './forms';
import { reachOf } from './path';
import { RAY_CHANNELS, blendStrip, emptyStrip, layPatches, layRays, packRays } from './rays';

const COLUMNS = 512;

function stripAt(unit: number) {
  const burst = burstAt(unit, true);
  const strip = emptyStrip(COLUMNS);
  layRays(strip, reachOf(FORMS[0], arcsAt(burst)[0], burst), burst, unit, 11);
  return strip;
}

function patchesAt(unit: number) {
  const burst = burstAt(unit, true);
  const strip = emptyStrip(COLUMNS);
  const reach = reachOf(FORMS[PATCH_ARC], arcsAt(burst)[PATCH_ARC], burst);
  layPatches(strip, reach, burst.patch, unit, 11);
  return strip;
}

const roughness = (row: Float32Array) =>
  row.slice(1).reduce((sum, value, index) => sum + Math.abs(value - row[index]), 0);

describe('the rays along an arc', () => {
  it('stand out in the breakup and hardly in the quiet arc', () => {
    expect(roughness(stripAt(52).light)).toBeGreaterThan(3 * roughness(stripAt(5).light));
  });

  it('are the same for the same moment', () => {
    expect(stripAt(63.7)).toEqual(stripAt(63.7));
  });

  it('flare and fade without a jump', () => {
    const [before, after] = [stripAt(56), stripAt(56.05)];
    before.light.forEach((light, column) =>
      expect(Math.abs(light - after.light[column])).toBeLessThan(1),
    );
  });

  it('are averaged over several moments', () => {
    const [strip, later] = [stripAt(52), stripAt(54)];
    const middle = strip.light.map((light, column) => (light + later.light[column]) / 2);
    blendStrip(strip, later, 0.5);
    strip.light.forEach((light, column) => expect(light).toBeCloseTo(middle[column]));
  });

  it('fill their row of the picture and no other', () => {
    const bytes = new Uint8Array(3 * COLUMNS * RAY_CHANNELS);
    packRays(stripAt(52), bytes, 1);
    const row = (index: number) =>
      bytes.subarray(index * COLUMNS * RAY_CHANNELS, (index + 1) * COLUMNS * RAY_CHANNELS);
    expect(Math.max(...row(0), ...row(2))).toBe(0);
    expect(Math.max(...row(1))).toBeGreaterThan(100);
  });

  it('become patches with faint gaps that blink late in the night', () => {
    expect(Math.min(...patchesAt(5).light)).toBe(1);
    const [now, later] = [patchesAt(90).light, patchesAt(93).light];
    expect(Math.min(...now)).toBeLessThan(0.5);
    expect(Math.max(...now)).toBeGreaterThan(1);
    expect(Math.max(...now.map((light, at) => Math.abs(light - later[at])))).toBeGreaterThan(0.3);
  });
});
