import { PLASMA } from '../constants';
import { cubic, quadratic, sampled } from './profile';
import type { Point } from './profile';

const CROSS: Point = [PLASMA.cross.r, PLASMA.cross.z];
const OUTBOARD_PULL: readonly [Point, Point] = [
  [1.93, 0.88],
  [2.42, 0.5],
];
const INBOARD_PULL: readonly [Point, Point] = [
  [1.31, 0.86],
  [1.28, 0.42],
];
const INNER_LEG_PULL: Point = [1.35, 1.19];
const OUTER_LEG_PULL: Point = [1.66, 1.305];

const flipped = ([r, z]: Point): Point => [r, -z];

function side(pull: readonly [Point, Point], middle: Point, steps: number): Point[] {
  const upper = sampled(steps, (t) => cubic(middle, pull[1], pull[0], CROSS, t));
  return [...upper.slice(1).map(flipped).reverse(), ...upper];
}

export function outboardEdge(steps: number): Point[] {
  return side(OUTBOARD_PULL, [PLASMA.outboard, 0], steps);
}

export function inboardEdge(steps: number): Point[] {
  return side(INBOARD_PULL, [PLASMA.inboard, 0], steps);
}

export function plasmaEdge(steps: number): Point[] {
  return [...outboardEdge(steps), ...inboardEdge(steps).reverse().slice(1)];
}

export type LegId = 'innerTop' | 'outerTop' | 'innerBottom' | 'outerBottom';

export function legs(steps: number): Record<LegId, Point[]> {
  const innerTop = sampled(steps, (t) => quadratic(CROSS, INNER_LEG_PULL, PLASMA.innerTarget, t));
  const outerTop = sampled(steps, (t) => quadratic(CROSS, OUTER_LEG_PULL, PLASMA.outerTarget, t));
  return {
    innerTop,
    outerTop,
    innerBottom: innerTop.map(flipped),
    outerBottom: outerTop.map(flipped),
  };
}

export function innerSurface(edge: readonly Point[], share: number): Point[] {
  const round = (1 - share) * PLASMA.minor;
  return edge.map(([r, z]) => {
    const angle = Math.atan2(z / 1.9, r - PLASMA.major);
    const soft = share * share * 0.6;
    const oval: Point = [
      PLASMA.major + (PLASMA.minor - round) * Math.cos(angle),
      1.75 * (PLASMA.minor - round) * Math.sin(angle),
    ];
    const scaled: Point = [PLASMA.major + (r - PLASMA.major) * share, z * share];
    return [scaled[0] * soft + oval[0] * (1 - soft), scaled[1] * soft + oval[1] * (1 - soft)];
  });
}
