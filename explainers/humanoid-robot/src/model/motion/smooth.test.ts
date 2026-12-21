import { describe, expect, it } from 'vitest';
import { SIDE_IDS } from '../../ids';
import type { Point, SegmentId, Side } from '../../ids';
import { FIT_KEYS } from '../phases';
import { FOOT, forwardKinematics, localToWorld } from '../skeleton';
import { LAST_STRIKE_SECONDS, footPhaseAt } from './feet';
import { poseAt } from '.';

const STEP = 0.02;
const MM = 1000;
const WINDOWS: readonly (readonly [number, number])[] = [
  [0, LAST_STRIKE_SECONDS],
  [FIT_KEYS.settleStart, FIT_KEYS.crouched],
  [FIT_KEYS.risen, FIT_KEYS.stood],
];
const LIMITS = { backMm: 1, changeMm: 5, strikeMm: 8, stillMm: 1, liftedM: 0.01, riseMm: 0.2 };
const SOLE: Point = [0, FOOT.soleY, 0];
const TRACKS: readonly (readonly [segment: string, axis: number])[] = [
  ['Shin', 2],
  ['Shin', 1],
  ['Foot', 1],
  ['Toe', 1],
];

interface Frame {
  readonly at: number;
  readonly points: Readonly<Record<string, Point>>;
}

function frames([from, to]: readonly [number, number]): Frame[] {
  const first = Math.round(from / STEP);
  return Array.from({ length: Math.round(to / STEP) - first + 1 }, (_, i) => {
    const at = (first + i) * STEP;
    const skeleton = forwardKinematics(poseAt(at, { fit: 'clean', gait: 'gen2', kneeBend: null }));
    const points: Record<string, Point> = {};
    SIDE_IDS.forEach((side) => {
      TRACKS.forEach(([segment]) => {
        points[`${side}${segment}`] = skeleton[`${side}${segment}` as SegmentId].position;
      });
      points[`${side}Sole`] = localToWorld(skeleton[`${side}Foot`], SOLE);
    });
    return { at, points };
  });
}

function landing(side: Side, at: number): boolean {
  return footPhaseAt(side, at).kind === 'stance' && footPhaseAt(side, at - STEP).kind === 'swing';
}

function lifted(side: Side, at: number, sole: Point): boolean {
  const phase = footPhaseAt(side, at);
  return phase.kind === 'swing' || (sole[1] > LIMITS.liftedM && at > phase.step.lands + STEP);
}

function travel(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * MM;
}

function measure() {
  const worst = { back: 0, change: 0, strike: 0, still: 0, fall: 0 };
  WINDOWS.map(frames).forEach((all) =>
    SIDE_IDS.forEach((side) => {
      TRACKS.forEach(([segment, axis]) => {
        const step = (i: number) =>
          (all[i + 1].points[`${side}${segment}`][axis] -
            all[i].points[`${side}${segment}`][axis]) *
          MM;
        all.slice(1, -1).forEach(({ at }, i) => {
          const jump = Math.abs(step(i + 1) - step(i));
          if (landing(side, at)) worst.strike = Math.max(worst.strike, jump);
          else worst.change = Math.max(worst.change, jump);
          if (segment === 'Shin' && axis === 2 && at <= LAST_STRIKE_SECONDS)
            worst.back = Math.max(worst.back, -step(i + 1));
        });
      });
      const soles = all.map(({ points }) => points[`${side}Sole`]);
      all.slice(1, -1).forEach(({ at }, i) => {
        const [before, now, next] = [soles[i], soles[i + 1], soles[i + 2]];
        if (lifted(side, at, now) && lifted(side, at - STEP, before)) {
          const moved = Math.max(travel(before, now), travel(now, next));
          worst.still = Math.max(worst.still, LIMITS.stillMm - moved);
        }
        const phase = footPhaseAt(side, at);
        const rising = (now[1] - before[1]) * MM > LIMITS.riseMm;
        if (phase.kind === 'stance' && phase.step.rolls && rising)
          worst.fall = Math.max(worst.fall, (now[1] - next[1]) * MM);
      });
    }),
  );
  return worst;
}

const WORST = measure();

describe('smooth gen2 legs through the walk, the settle and the step back', () => {
  it('never moves a knee backward while walking', () => {
    expect(WORST.back).toBeLessThanOrEqual(LIMITS.backMm);
  });

  it('changes the knee step and the vertical step of ankle and toe hinge by at most 5 mm', () => {
    expect(WORST.change).toBeLessThanOrEqual(LIMITS.changeMm);
    expect(WORST.strike).toBeLessThanOrEqual(LIMITS.strikeMm);
  });

  it('never holds a lifted sole still before it lands', () => {
    expect(WORST.still).toBeLessThanOrEqual(0);
  });

  it('keeps lifting the heel once it rises until toe-off', () => {
    expect(WORST.fall).toBeLessThanOrEqual(0);
  });
});
