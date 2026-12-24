import type { Matrix4 } from 'three';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { repairAt } from '../../../model/repair';
import { INBOARD_RAIL, ARM_BOOM } from '../repair/dimensions';
import { LEFT, RIGHT, solveFigure } from '../repair/suit/figure';
import type { Side } from '../repair/suit/figure';
import { SHOULDER, armGoalAt, reachFor, wristOf } from './armReach';
import { armHands, armWalkerAt } from './armWalker';
import { placeOf } from './frames';
import { mixGrips } from './grips';
import { lineEndAt, plugAt } from './lines';
import { oldModuleAt, spareModuleAt } from './modules';
import type { Moment, Performer } from './moment';
import { play } from './stances';
import type { GripPlan } from './stances';
import { tetheredHands, tetheredWalkerAt } from './tetheredWalker';
import { WHEN, during } from './when';

const STEP = 0.05;
const WALKS = [
  [WHEN.firstWalk.come[0] + 0.4, WHEN.firstWalk.leave[0] + 0.4],
  [WHEN.secondWalk.come[0] + 0.4, WHEN.secondWalk.leave[0] + 0.4],
] as const;
const TRUSS_FRONT = 0.95;
const SIDES = [LEFT, RIGHT] as const;

const isAtWork = (plan: GripPlan, phase: number): boolean =>
  plan.some(([from, to]) => phase >= from && phase <= to);

const momentAt = (phase: number): Moment => ({ phase, repair: repairAt(phase) });
const MOMENTS = WALKS.flatMap(([from, to]) =>
  Array.from({ length: Math.round((to - from) / STEP) }, (_, i) => momentAt(from + i * STEP)),
);

const WALKERS = [
  { name: 'the walker on the arm', walkerAt: armWalkerAt, plans: armHands },
  { name: 'the tethered walker', walkerAt: tetheredWalkerAt, plans: tetheredHands },
] as const;

function worst(measure: (moment: Moment) => number): { value: number; phase: number } {
  return MOMENTS.reduce(
    (found, moment) => {
      const value = measure(moment);
      return value > found.value ? { value, phase: Number(moment.phase.toFixed(2)) } : found;
    },
    { value: -Infinity, phase: 0 },
  );
}

const handInBay = ({ frame, pose }: Performer, side: Side): Vector3 =>
  new Vector3(...pose.hands[side].bar).applyMatrix4(frame);

describe.each(WALKERS)('$name', ({ walkerAt, plans }) => {
  it.each([LEFT, RIGHT] as const)('reaches all his hand %s holds', (side) => {
    const { value, phase } = worst((moment) => {
      if (moment.repair.walkers < 1 || !isAtWork(plans[side], moment.phase)) return 0;
      const wanted = play(plans[side], moment, mixGrips).bar;
      return wanted.distanceTo(handInBay(walkerAt(moment), side));
    });
    expect(value, `at phase ${phase}`).toBeLessThan(0.004);
  });

  it('keeps his boots out of the truss', () => {
    const { value, phase } = worst((moment) => {
      const { frame, pose } = walkerAt(moment);
      const { feet } = solveFigure(pose);
      return Math.max(
        ...SIDES.map((side) => TRUSS_FRONT - placeOf(frame.clone().multiply(feet[side])).y),
      );
    });
    expect(value, `at phase ${phase}`).toBeLessThan(0);
  });

  it('never jumps', () => {
    const { value, phase } = worst((moment) => {
      const next = momentAt(moment.phase + STEP / 10);
      return placeOf(walkerAt(moment).frame).distanceTo(placeOf(walkerAt(next).frame));
    });
    expect(value, `at phase ${phase}`).toBeLessThan(0.03);
  });
});

const offRail = (module: Matrix4, point: Vector3): number => {
  const { x, y, z } = point.clone().applyMatrix4(module.clone().invert());
  return Math.hypot(
    x - INBOARD_RAIL.x,
    z - INBOARD_RAIL.z,
    Math.max(0, INBOARD_RAIL.from - y, y - INBOARD_RAIL.to),
  );
};

describe('the module', () => {
  it.each([
    ['old', during(WHEN.old.carry, 0.1), oldModuleAt],
    ['old', during(WHEN.old.carry, 0.9), oldModuleAt],
    ['spare', during(WHEN.spare.carry, 0.5), spareModuleAt],
    ['spare', during(WHEN.spare.slide, 0.1), spareModuleAt],
  ] as const)('%s one stays in both hands at %s', (_, phase, moduleAt) => {
    const moment = momentAt(phase);
    const walker = armWalkerAt(moment);
    SIDES.forEach((side) =>
      expect(offRail(moduleAt(moment.repair), handInBay(walker, side))).toBeLessThan(1e-6),
    );
  });

  it('goes the last stretch without his hands', () => {
    const moment = momentAt(during(WHEN.spare.slide, 0.91));
    const { y } = handInBay(armWalkerAt(moment), RIGHT);
    expect(y).toBeGreaterThan(INBOARD_RAIL.to);
  });
});

describe('the arm', () => {
  it('reaches the foot plate without being stretched out', () => {
    const { value, phase } = worst((moment) => {
      const { frame, plateYaw } = armWalkerAt(moment);
      return wristOf(armGoalAt(moment.phase, frame, plateYaw).hand).distanceTo(SHOULDER);
    });
    expect(value, `at phase ${phase}`).toBeLessThan(2 * ARM_BOOM * 0.985);
  });

  it('ends at the wrist with booms of one length', () => {
    const { frame, plateYaw } = armWalkerAt(momentAt(during(WHEN.old.carry, 0.5)));
    const { fore, hand } = reachFor(armGoalAt(during(WHEN.old.carry, 0.5), frame, plateYaw));
    const tip = new Vector3(0, ARM_BOOM, 0).applyMatrix4(fore);
    expect(tip.distanceTo(wristOf(hand))).toBeLessThan(0.02);
  });
});

describe('the lines', () => {
  it('go back to the place they came from', () => {
    const [before, after] = [WHEN.firstWalk.come[0], WHEN.secondWalk.leave[1]].map(repairAt);
    [0, 1, 2, 3].forEach((line) =>
      expect(lineEndAt(before, line).at.equals(lineEndAt(after, line).at)).toBe(true),
    );
    [0, 1, 2, 3, 4].forEach((plug) =>
      expect(plugAt(before, plug).equals(plugAt(after, plug))).toBe(true),
    );
  });
});
