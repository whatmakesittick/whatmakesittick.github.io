import { describe, expect, it } from 'vitest';
import { CYCLE, secondsAt } from './clock';
import { unitAt } from './clock.testkit';
import { EARTH_KM, PROBES } from './scale';
import { SNAP_RE, tailAt } from './tail';

const at = (unit: number, south = true) => tailAt(unit, secondsAt(unit), south);
const after = (seconds: number) => at(unitAt(seconds));

describe('the magnetotail', () => {
  it('stretches until the snap and springs back afterwards', () => {
    expect(at(22).stretch).toBe(1);
    expect(at(10).stretch).toBeLessThan(at(20).stretch);
    expect(at(82).stretch).toBeLessThan(0.3);
  });

  it('is whole until just before the snap', () => {
    [0, 20, 21].forEach((unit) => expect(at(unit)).toMatchObject({ cut: 0, island: 0, jet: 0 }));
    expect(at(24).cut).toBeGreaterThan(at(22).cut);
  });

  it('is torn when the clock of the snap starts, before anything flies away', () => {
    expect(at(22).cut).toBeGreaterThan(0.01);
    expect(at(22).island).toBeGreaterThan(0.004);
    expect(at(22)).toMatchObject({ jet: 0, pulse: 0, jetRe: SNAP_RE, xLineRe: SNAP_RE });
  });

  it('sends the flow past the third spacecraft when it was measured there', () => {
    expect(after(144).jetRe).toBeCloseTo(-PROBES.p3[0], 2);
    const kms = ((SNAP_RE - after(100).jetRe) * EARTH_KM) / 100;
    expect(kms).toBeGreaterThan(380);
    expect(kms).toBeLessThan(420);
  });

  it('brings the pulse to the Earth with the first light', () => {
    expect(after(48).pulse).toBeCloseTo(0.5);
    expect(after(96).pulse).toBeCloseTo(1);
  });

  it('sends the plasmoid away', () => {
    expect(after(225).plasmoidRe).toBeCloseTo(45, 0);
    expect(after(700).island).toBe(0);
  });

  it('stays calm when the field of the wind points north', () => {
    [0, 22, 40, 90].forEach((unit) => expect(at(unit, false)).toEqual(at(0, false)));
    expect(at(40, false)).toMatchObject({ cut: 0, island: 0, jet: 0, pulse: 0 });
  });

  it('moves without a jump', () => {
    for (let unit = 0; unit < CYCLE; unit += 0.1) {
      const [now, next] = [at(unit), at(unit + 0.1)];
      expect(Math.abs(next.stretch - now.stretch)).toBeLessThan(0.02);
      expect(Math.abs(next.jetRe - now.jetRe)).toBeLessThan(0.2);
      expect(Math.abs(next.cut - now.cut)).toBeLessThan(0.002);
    }
  });
});
