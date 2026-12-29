import type { Direction, Point } from '../ids';

export function dot(a: Point, b: Point): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Point, b: Point): Point {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function scaled(a: Point, factor: number): Point {
  return [a[0] * factor, a[1] * factor, a[2] * factor];
}

export function sum(...points: readonly Point[]): Point {
  return points.reduce((all, [x, y, z]) => [all[0] + x, all[1] + y, all[2] + z], [0, 0, 0]);
}

export function normalised(a: Point): Direction {
  return scaled(a, 1 / Math.hypot(...a));
}

export function slerp(from: Direction, to: Direction, share: number): Direction {
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(from, to))));
  if (angle < 1e-6) return to;
  const weight = (part: number) => Math.sin(part * angle) / Math.sin(angle);
  return normalised(sum(scaled(from, weight(1 - share)), scaled(to, weight(share))));
}
