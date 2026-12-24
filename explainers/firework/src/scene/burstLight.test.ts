import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { PackingId } from '../ids';
import { longestBurn, starList } from '../model/packing';
import { STAR_COLORS } from '../theme';
import {
  CLIMB_EMBERS,
  EMBER_TONE,
  burstLight,
  crowdShare,
  glowTone,
  mergedLight,
  starLight,
} from './burstLight';
import type { SkyLight } from './parts/night';

const LIT_AGE = 0.5;

function lightOf(packing: PackingId, age: number) {
  return burstLight(starList(packing), age);
}

function light(strength: number, place: readonly [number, number, number], radius: number) {
  const glow = EMBER_TONE.clone().setLength(strength);
  return { glow, place: new Vector3(...place), radius } satisfies SkyLight;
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

describe('many lights in one', () => {
  const embers = CLIMB_EMBERS * EMBER_TONE.length();
  const climbing = [-200, -105, 85, 105, 190].map((x) => light(embers, [x, 40, 0], 8));

  function awayFrom(burst: SkyLight): number {
    return mergedLight([...climbing, burst]).place.distanceTo(burst.place);
  }

  it('has the strength of all of them', () => {
    const { glow } = mergedLight([...climbing, light(0.8, [-70, 185, 120], 60)]);
    expect(glow.length()).toBeCloseTo(0.8 + climbing.length * embers, 6);
  });

  it('stays with the burst while other shells climb', () => {
    const [dying, opening] = [
      light(embers, [-70, 185, 120], 45),
      light(6 * embers, [0, 190, 0], 8),
    ];
    expect(awayFrom(dying)).toBeLessThan(dying.radius / 10);
    expect(awayFrom(opening)).toBeLessThan(40);
  });

  it('stands in the middle of a pair of equal bursts', () => {
    const pair = [-190, 190].map((x) => light(0.8, [x, 170, -60], 70));
    const { place, radius } = mergedLight([...climbing, ...pair]);
    expect(Math.abs(place.x)).toBeLessThan(1);
    expect(radius).toBeCloseTo(70, 0);
  });

  it('is dark where there is none', () => {
    expect(mergedLight([]).glow.length()).toBe(0);
  });
});
