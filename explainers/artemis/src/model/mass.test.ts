import { describe, expect, it } from 'vitest';
import { MASS_PART_IDS } from '../ids';
import type { Run } from '../ids';
import { CYCLE, FLIGHT, KEPT, aimedRun, secondsAt } from './clock';
import { FULL_MASS, massAt } from './mass';
import { MOMENTS } from './moments';

const UNITS = Array.from({ length: CYCLE * 50 + 1 }, (_, index) => index / 50);
const LIFTOFF_UNIT = 12;
const AIMED = aimedRun(1545);
const RUNS: readonly Run[] = [FLIGHT, KEPT, AIMED, aimedRun(11_545)];

const TABLE = [
  [0, 1587.5],
  [3, 2290.8],
  [12, 2604],
  [24, 1604.4],
  [30, 897.7],
  [37, 777.4],
  [44, 183.6],
  [45, 60.7],
  [50, 60.7],
  [54.3, 36.4],
  [57, 25.9],
  [63, 22.9],
  [67, 22.7],
  [82, 10.4],
  [90, 9.6],
  [100, 9.3],
] as const;

const DROPS = [
  ['boosters', 190],
  ['tower', 8.2],
  ['core', 122.9],
  ['upper', 10.5],
  ['module', 12.1],
] as const;

function totalAt(unit: number, run: Run): number {
  return massAt(secondsAt(unit, run), run).total;
}

describe('mass', () => {
  it('matches the table of the spec', () => {
    TABLE.forEach(([unit, tonnes]) => expect(totalAt(unit, FLIGHT)).toBeCloseTo(tonnes, 1));
  });

  it('is always the sum of its parts, and no part is ever below zero', () => {
    RUNS.forEach((run) =>
      UNITS.forEach((unit) => {
        const { parts, total } = massAt(secondsAt(unit, run), run);
        const values = MASS_PART_IDS.map((id) => parts[id]);
        expect(Math.min(...values)).toBeGreaterThan(-1e-9);
        expect(values.reduce((sum, value) => sum + value, 0)).toBeCloseTo(total, 9);
        MASS_PART_IDS.forEach((id) => expect(parts[id]).toBeLessThan(FULL_MASS[id] + 1e-9));
      }),
    );
  });

  it('only rises while the tanks fill and never after liftoff', () => {
    RUNS.forEach((run) =>
      UNITS.slice(1).forEach((unit, index) => {
        const change = totalAt(unit, run) - totalAt(UNITS[index], run);
        if (unit <= LIFTOFF_UNIT) expect(change).toBeGreaterThan(-1e-9);
        else expect(change).toBeLessThan(1e-9);
      }),
    );
  });

  it('drops the empty pieces at their moments', () => {
    DROPS.forEach(([moment, tonnes]) => {
      const at = MOMENTS[moment];
      const drop = massAt(at - 1e-3, FLIGHT).total - massAt(at, FLIGHT).total;
      expect(drop).toBeCloseTo(tonnes, 1);
    });
  });

  it('keeps everything in the run that drops nothing', () => {
    expect(massAt(129.01, KEPT).total).toBeCloseTo(1087.7, 1);
    expect(totalAt(44, KEPT)).toBeCloseTo(381.8, 1);
    expect(totalAt(CYCLE, KEPT)).toBeCloseTo(381.8, 0);
  });

  it('keeps the service module on the paths that never come home', () => {
    expect(totalAt(CYCLE, AIMED)).toBeCloseTo(22.5, 1);
  });

  it('is mostly propellant at liftoff', () => {
    const { parts, total } = massAt(0, FLIGHT);
    const { boosterFuel, hydrogen, oxygen, upperFuel, moduleFuel } = parts;
    const share = (boosterFuel + hydrogen + oxygen + upperFuel + moduleFuel) / total;
    expect(share).toBeCloseTo(0.875, 2);
  });
});
