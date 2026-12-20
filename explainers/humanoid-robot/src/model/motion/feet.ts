import { smoothstep } from '@core/math';
import type { Point, Side } from '../../ids';
import { FOOTFALLS } from '../layout';
import type { Footfall } from '../layout';
import { STEP_SECONDS } from '../phases';
import { blendPoint } from './keys';

export const DOUBLE_SUPPORT_SECONDS = 0.2;
export const SWING_LIFT_M = 0.05;

const SWING_SECONDS = STEP_SECONDS - DOUBLE_SUPPORT_SECONDS;

export interface FootState {
  readonly ankle: Point;
  readonly planted: boolean;
}

interface Step extends Footfall {
  readonly lifts: number;
}

function otherSide(side: Side): Side {
  return side === 'right' ? 'left' : 'right';
}

function footfallsOf(side: Side): readonly Footfall[] {
  return FOOTFALLS.filter((footfall) => footfall.side === side);
}

function liftTime(side: Side, landing: Footfall): number {
  const before = footfallsOf(otherSide(side)).filter(({ lands }) => lands < landing.lands);
  const support = before.length
    ? before[before.length - 1].lands + DOUBLE_SUPPORT_SECONDS
    : -Infinity;
  return Math.max(landing.lands - SWING_SECONDS, support);
}

function stepsOf(side: Side): readonly Step[] {
  return footfallsOf(side).map((footfall, i) => ({
    ...footfall,
    lifts: i === 0 ? footfall.lands : liftTime(side, footfall),
  }));
}

const STEPS: Readonly<Record<Side, readonly Step[]>> = {
  right: stepsOf('right'),
  left: stepsOf('left'),
};

function plantedIndex(steps: readonly Step[], seconds: number): number {
  const next = steps.findIndex(({ lands }) => lands > seconds);
  return next === -1 ? steps.length - 1 : Math.max(next - 1, 0);
}

export function footAt(side: Side, seconds: number): FootState {
  const steps = STEPS[side];
  const index = plantedIndex(steps, seconds);
  const current = steps[index];
  const next = steps[index + 1];
  if (!next || seconds <= next.lifts) return { ankle: current.ankle, planted: true };
  const share = (seconds - next.lifts) / (next.lands - next.lifts);
  const [x, y, z] = blendPoint(current.ankle, next.ankle, smoothstep(share));
  return { ankle: [x, y + SWING_LIFT_M * Math.sin(Math.PI * share), z], planted: false };
}
