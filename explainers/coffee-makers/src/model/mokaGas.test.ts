import { describe, expect, it } from 'vitest';
import { WATER } from './recipes';
import { mokaGasAt, saturationKpa, trappedAirKpa } from './mokaGas';

const TOLERANCE = 0.005;

describe('saturationKpa', () => {
  it.each([
    [60, 19.946],
    [100, 101.42],
    [120, 198.67],
  ])('matches the steam table at %i degrees', (tempC, kpa) => {
    expect(Math.abs(saturationKpa(tempC) / kpa - 1)).toBeLessThan(TOLERANCE);
  });
});

describe('trappedAirKpa', () => {
  it('leaves no push at room temperature', () => {
    expect(mokaGasAt(WATER.roomC).pushBar).toBeCloseTo(0, 2);
  });

  it('grows with temperature at fixed volume', () => {
    expect(trappedAirKpa(100)).toBeGreaterThan(trappedAirKpa(20));
  });
});

describe('mokaGasAt', () => {
  it('gives the facts for 70 degrees', () => {
    const gas = mokaGasAt(70);
    expect(gas.vapourBar).toBeCloseTo(0.31, 2);
    expect(gas.airBar).toBeCloseTo(1.16, 2);
    expect(gas.totalBar).toBeCloseTo(1.47, 2);
    expect(gas.pushBar).toBeCloseTo(0.46, 2);
  });
});
