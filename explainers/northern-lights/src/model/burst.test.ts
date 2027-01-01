import { describe, expect, it } from 'vitest';
import type { BurstReading } from '../ids';
import { ARC_COUNT, PATCH_ARC, arcsAt, burstAt } from './burst';
import { CYCLE } from './clock';
import { unitAt } from './clock.testkit';
import { FLARE, KM_PER_DEGREE } from './scale';

const at = (unit: number) => burstAt(unit, true);

function edgeLatitude(seconds: number): number {
  return FLARE.latitude + at(unitAt(seconds)).polewardKm / KM_PER_DEGREE;
}

describe('the burst', () => {
  it('is quiet before the first light and brightest in the breakup', () => {
    expect(at(37).kilorayleigh).toBeLessThan(7);
    expect(at(44).kilorayleigh).toBeCloseTo(28);
    const units = Array.from({ length: 101 }, (_, unit) => unit);
    const brightest = units.reduce((best, unit) =>
      at(unit).kilorayleigh > at(best).kilorayleigh ? unit : best,
    );
    expect(brightest).toBe(52);
  });

  it('clearly brightens the arc at the first light, and not before', () => {
    expect(at(36).kilorayleigh).toBeLessThan(1.1 * at(22).kilorayleigh);
    expect(at(38).kilorayleigh).toBeGreaterThan(2 * at(36).kilorayleigh);
  });

  it('spreads towards the pole as the cameras saw it', () => {
    expect(edgeLatitude(225)).toBeCloseTo(60, 1);
    expect(edgeLatitude(597)).toBeCloseTo(62, 1);
    expect(edgeLatitude(1137)).toBeCloseTo(64.5, 1);
  });

  it('spreads to both sides and further to the east', () => {
    [50, 66, 82].forEach((unit) => {
      expect(at(unit).eastKm).toBeGreaterThan(at(unit).westKm);
      expect(at(unit).westKm).toBeGreaterThan(at(40).westKm);
    });
  });

  it('does not happen when the field of the wind points north', () => {
    [0, 30, 52, 90].forEach((unit) => expect(burstAt(unit, false)).toEqual(at(0)));
  });

  it('moves without a jump', () => {
    const keys = Object.keys(at(0)) as (keyof BurstReading)[];
    for (let unit = 0; unit < CYCLE; unit += 0.1) {
      const [now, next] = [at(unit), at(unit + 0.1)];
      keys.forEach((key) => {
        const step = Math.abs(next[key] - now[key]);
        expect(step).toBeLessThan(key === 'kilorayleigh' ? 25 : key.endsWith('Km') ? 7 : 0.4);
      });
    }
  });
});

describe('the arcs', () => {
  it('start as one arc with a faint companion', () => {
    const arcs = arcsAt(at(0));
    expect(arcs).toHaveLength(ARC_COUNT);
    const [onset, ...others] = arcs;
    expect(onset).toMatchObject({ northKm: 0, weight: 1 });
    others.forEach(({ weight }) => expect(weight).toBeLessThan(0.4));
  });

  it('fill the sky up to the poleward edge and end as patches in the south', () => {
    const [late, end] = [at(80), at(CYCLE)];
    expect(arcsAt(late)[4].northKm).toBeCloseTo(late.polewardKm);
    expect(arcsAt(late)[4].weight).toBeGreaterThan(0.8);
    expect(arcsAt(end)[PATCH_ARC].weight).toBeGreaterThan(0.8);
    expect(arcsAt(end)[PATCH_ARC].northKm).toBeLessThan(0);
  });

  it('never let an arc pop in', () => {
    for (let unit = 0; unit < CYCLE; unit += 0.1) {
      const [now, next] = [arcsAt(at(unit)), arcsAt(at(unit + 0.1))];
      now.forEach(({ weight }, index) =>
        expect(Math.abs(next[index].weight - weight)).toBeLessThan(0.02),
      );
    }
  });
});
