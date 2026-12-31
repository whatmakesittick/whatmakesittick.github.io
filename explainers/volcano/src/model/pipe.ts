import { smoothstep } from '@core/math';
import type { Point } from '../ids';
import { CUT_Z, VENTS } from './layout';
import { toUnits } from './scale';
import { inverse, valueAt } from './tables';
import type { Knots } from './tables';

export const PIPE = {
  endM: 1500,
  straightM: 300,
  lean: 9.5,
  radius: 0.2,
  mouthRadius: 0.35,
  mouthM: 40,
  forkM: 220,
} as const;

export const DEPTH_RANGE = { min: 0, max: 100, step: 1 } as const;

export const DEPTH_KNOTS: Knots = [
  [0, PIPE.endM],
  [15, 600],
  [30, 380],
  [70, 280],
  [100, 0],
];

const DEEPEST_FIRST = inverse(DEPTH_KNOTS).toReversed();

export function depthOf(slider: number): number {
  return valueAt(DEPTH_KNOTS, slider);
}

export function sliderOf(depthM: number): number {
  return valueAt(DEEPEST_FIRST, depthM);
}

export function pipePoint(depthM: number): Point {
  return [PIPE.lean * smoothstep(depthM, PIPE.straightM, PIPE.endM), -toUnits(depthM), CUT_Z];
}

export function pipeRadius(depthM: number): number {
  const open = 1 - smoothstep(depthM, 0, PIPE.mouthM);
  return PIPE.radius + (PIPE.mouthRadius - PIPE.radius) * open;
}

export function branchPoint(depthM: number): Point {
  const share = 1 - smoothstep(depthM, 0, PIPE.forkM);
  const [x, , z] = VENTS.north;
  return [x * share, -toUnits(Math.min(depthM, PIPE.forkM)), z * share];
}
