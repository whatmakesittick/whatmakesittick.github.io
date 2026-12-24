import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { PackingId } from '../ids';
import { longestBurn, starList } from '../model/packing';
import { STAR_COLORS } from '../theme';
import { burstLight, crowdShare, glowTone, starLight } from './burstLight';

const LIT_AGE = 0.5;

function lightOf(packing: PackingId, age: number) {
  return burstLight(starList(packing), age);
}

describe('the light of the burst', () => {
  it('is dark before the stars catch fire and after the last one burns out', () => {
    PACKING_IDS.forEach((packing) =>
      [0, Math.max(...starList(packing).map(({ burn }) => burn))].forEach((age) => {
        const { tone, burning } = lightOf(packing, age);
        expect(burning).toBeCloseTo(0, 6);
        expect(tone.length()).toBeCloseTo(0, 6);
      }),
    );
  });

  it('has every star alight soon after the break', () => {
    PACKING_IDS.forEach((packing) => expect(lightOf(packing, LIT_AGE).burning).toBeCloseTo(1, 6));
  });

  it('takes the first colour of the stars and then the second', () => {
    const { first, second } = STAR_COLORS.ball;
    const dying = longestBurn('ball') * 0.8;
    const share = crowdShare(starList('ball').length);
    expect(
      lightOf('ball', LIT_AGE).tone.distanceTo(glowTone(first).multiplyScalar(share)),
    ).toBeLessThan(1e-6);
    const late = lightOf('ball', dying);
    const wanted = glowTone(second).multiplyScalar(share * late.burning);
    expect(late.tone.distanceTo(wanted)).toBeLessThan(1e-6);
  });

  it('only fades once the stars start to go out', () => {
    const burn = longestBurn('double');
    const shares = Array.from({ length: 12 }, (_, step) => 0.4 + (step / 11) * (burn - 0.4));
    shares.reduce((before, age) => {
      const { burning } = lightOf('double', age);
      expect(burning).toBeLessThanOrEqual(before + 1e-9);
      return burning;
    }, 1);
  });

  it('is stronger the more stars there are, up to a full ball', () => {
    expect(crowdShare(26)).toBeLessThan(crowdShare(110));
    expect(crowdShare(110)).toBeLessThan(1);
    expect(crowdShare(900)).toBe(1);
  });

  it('dims a star before its last moment', () => {
    expect(starLight({ burn: 2 }, 1.9)).toBeLessThan(0.5);
    expect(starLight({ burn: 2 }, 1.9)).toBeGreaterThan(0);
  });
});
