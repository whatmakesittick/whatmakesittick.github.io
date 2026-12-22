export type Point = readonly [r: number, z: number];

const CLOSE = 1e-9;

const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function quadratic(a: Point, b: Point, c: Point, t: number): Point {
  return lerp(lerp(a, b, t), lerp(b, c, t), t);
}

export function cubic(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  return lerp(quadratic(a, b, c, t), quadratic(b, c, d, t), t);
}

export function sampled(count: number, at: (t: number) => Point): Point[] {
  return Array.from({ length: count + 1 }, (_, index) => at(index / count));
}

export function roundCorners(
  points: readonly Point[],
  radii: readonly number[],
  steps: number,
): Point[] {
  return points.flatMap((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    const radius = radii[index] ?? 0;
    if (!before || !after || radius === 0) return [point];
    const start = lerp(point, before, Math.min(0.5, radius / distance(point, before)));
    const end = lerp(point, after, Math.min(0.5, radius / distance(point, after)));
    return sampled(steps, (t) => quadratic(start, point, end, t));
  });
}

export function mirrored(upper: readonly Point[]): Point[] {
  const lower = upper.map(([r, z]): Point => [r, -z]).reverse();
  const joined = [...lower, ...upper];
  return joined.filter(
    (point, index) => index === 0 || distance(point, joined[index - 1] ?? point) > CLOSE,
  );
}

export function subdivided(points: readonly Point[], longest: number): Point[] {
  return points.flatMap((point, index) => {
    const next = points[index + 1];
    if (!next) return [point];
    const pieces = Math.max(1, Math.ceil(distance(point, next) / longest));
    return sampled(pieces, (t) => lerp(point, next, t)).slice(0, -1);
  });
}

export function normals(points: readonly Point[]): Point[] {
  return points.map((point, index) => {
    const before = points[index - 1] ?? point;
    const after = points[index + 1] ?? point;
    const length = distance(before, after) || 1;
    return [(after[1] - before[1]) / length, -(after[0] - before[0]) / length];
  });
}

export function offset(points: readonly Point[], by: (point: Point) => number): Point[] {
  const sides = normals(points);
  return points.map((point, index) => {
    const side = sides[index] ?? [0, 0];
    const amount = by(point);
    return [point[0] + side[0] * amount, point[1] + side[1] * amount];
  });
}

export function arcLengths(points: readonly Point[]): number[] {
  let total = 0;
  return points.map((point, index) => (total += distance(point, points[index - 1] ?? point)));
}
