import { describe, expect, it } from 'vitest';
import type { OceanChoices } from '../ids';
import { BAY } from '../model/layout';
import { readOcean } from '../model/ocean';
import { xToLon } from '../model/scale';
import { onTheCut } from './anchors';
import { SettlingOcean, borderYAt } from './drawnOcean';

const ONE_WAVE: OceanChoices = { year: 'el-nino', waves: 'one', wind: null };
const LEAST_STEP = 0.02;
const LONGEST_STEP = 0.2;

describe('a label on the cut', () => {
  const { drawn } = new SettlingOcean(readOcean(3.8, ONE_WAVE), true);
  const at = (x: number) => onTheCut(drawn, xToLon(x));

  it('lies on the face the reader sees on both sides of the step', () => {
    expect(at(2)[2]).toBeGreaterThan(0);
    expect(at(2)[2]).toBeLessThan(0.2);
    expect(at(11)[2]).toBeGreaterThan(BAY.south);
    expect(at(11)[0]).toBeCloseTo(11, 6);
    expect(at(11)[1]).toBeCloseTo(borderYAt(drawn, xToLon(11)), 6);
  });

  it('walks round the step without a leap', () => {
    for (let x = BAY.west - 1; x < BAY.west + 2; x += LEAST_STEP) {
      const [fromX, , fromZ] = at(x);
      const [toX, , toZ] = at(x + LEAST_STEP);
      expect(Math.hypot(toX - fromX, toZ - fromZ)).toBeLessThan(LONGEST_STEP);
    }
  });
});
