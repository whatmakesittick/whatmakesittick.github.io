import { describe, expect, it } from 'vitest';
import { PACKING_IDS } from '../ids';
import type { BurstConditions } from '../ids';
import { INNER, OUTER } from './geometry';
import { isFlat, starList } from './packing';
import {
  GRAVITY,
  OUTER_BURN,
  OUTER_DRAG,
  OUTER_SPEED,
  SHAPE_REACH,
  SHAPE_TIME,
  launchSpeed,
  reach,
  sink,
  speedAfter,
  starPosition,
} from './starMotion';

const AT_REST: BurstConditions = { shellSpeed: 0, air: 'on' };
const NO_AIR: BurstConditions = { shellSpeed: 0, air: 'off' };
const STEPS = 4000;
const SAMPLES = [0.25, 0.5, 1, SHAPE_TIME, 2, 2.39];

type Heading = readonly [across: number, up: number];

const LEVEL: Heading = [1, 0];
const UP: Heading = [0, 1];
const DOWN: Heading = [0, -1];

function stepByStep(until: number, [towards, upwards]: Heading): Heading {
  const step = until / STEPS;
  let [across, up] = [0, 0];
  let [along, rising] = [OUTER_SPEED * towards, OUTER_SPEED * upwards];
  for (let index = 0; index < STEPS; index += 1) {
    const share = 1 - ((index + 0.5) * step) / OUTER_BURN;
    const braked = 1 / (1 + (OUTER_DRAG / share) * Math.hypot(along, rising) * step);
    along *= braked;
    rising = (rising - GRAVITY * step) * braked;
    across += along * step;
    up += rising * step;
  }
  return [across, up];
}

describe('star motion', () => {
  it('stays close to a star that shrinks step by step', () => {
    SAMPLES.forEach((age) => {
      const [distance] = stepByStep(age, LEVEL);
      const middle = (stepByStep(age, UP)[1] + stepByStep(age, DOWN)[1]) / 2;
      expect(Math.abs(reach(OUTER_SPEED, OUTER.size, age) - distance)).toBeLessThan(1.5);
      expect(Math.abs(sink(age, 'on') + middle)).toBeLessThan(0.6);
    });
  });

  it('opens about 155 m wide and sinks about 9 m by the time it burns out', () => {
    expect(2 * reach(OUTER_SPEED, OUTER.size, OUTER_BURN)).toBeCloseTo(155, -1);
    expect(Math.abs(2 * reach(OUTER_SPEED, OUTER.size, OUTER_BURN) - 155)).toBeLessThan(2);
    expect(Math.abs(sink(OUTER_BURN, 'on') - 9)).toBeLessThan(1);
  });

  it('halves the speed in half a second and is still moving at burn-out', () => {
    const halfway = speedAfter(OUTER_SPEED, OUTER.size, 0.5, 'on');
    const last = speedAfter(OUTER_SPEED, OUTER.size, OUTER_BURN, 'on');
    expect(Math.abs(halfway - OUTER_SPEED / 2)).toBeLessThan(5);
    expect(last).toBeGreaterThan(5);
    expect(last).toBeLessThan(15);
  });

  it('never moves a star back while it burns', () => {
    for (let age = 0.05; age <= OUTER_BURN; age += 0.05) {
      const before = reach(OUTER_SPEED, OUTER.size, age - 0.05);
      expect(reach(OUTER_SPEED, OUTER.size, age)).toBeGreaterThan(before);
    }
  });

  it('flies about three times as far without air', () => {
    const [star] = starList('ball');
    const [distance] = stepByStep(OUTER_BURN, LEVEL);
    const [x, y, z] = starPosition(star, OUTER_BURN, NO_AIR);
    const thrown = Math.hypot(x, y + sink(OUTER_BURN, 'off'), z);
    expect(thrown).toBeCloseTo(OUTER_SPEED * OUTER_BURN, 0);
    expect(thrown / distance).toBeGreaterThan(2.8);
    expect(thrown / distance).toBeLessThan(3.3);
  });

  it('gives the outer ball its chosen speed and the inner ball half of it', () => {
    expect(launchSpeed([OUTER.orbit, 0, 0], OUTER.size)).toBeCloseTo(OUTER_SPEED, 6);
    const inner = launchSpeed([0, INNER.orbit, 0], INNER.size);
    expect(Math.abs(inner - OUTER_SPEED / 2)).toBeLessThan(1);
  });

  it.each(PACKING_IDS.filter(isFlat))('draws the %s in the sky as on the sheet', (packing) => {
    const scale = SHAPE_REACH / OUTER.orbit;
    starList(packing).forEach((star) => {
      const [x, y, z] = starPosition(star, SHAPE_TIME, AT_REST);
      expect(x).toBeCloseTo(star.place[0] * scale, 6);
      expect(y + sink(SHAPE_TIME, 'on')).toBeCloseTo(star.place[1] * scale, 6);
      expect(z).toBeCloseTo(star.place[2] * scale, 6);
    });
  });

  it('adds the speed of the shell to every star', () => {
    const rising: BurstConditions = { shellSpeed: 41, air: 'on' };
    const heights = starList('double').map((star) => starPosition(star, 1, rising)[1]);
    const evenly = starList('double').map((star) => starPosition(star, 1, AT_REST)[1]);
    expect(Math.max(...heights)).toBeGreaterThan(Math.max(...evenly) + 5);
    expect(Math.min(...heights)).toBeGreaterThan(Math.min(...evenly) + 5);
  });
});
