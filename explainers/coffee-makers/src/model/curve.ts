import { clamp, lerp } from '@core/math';

export type CurvePoint = readonly [x: number, y: number];

export type Curve = readonly CurvePoint[];

export function sampleCurve(points: Curve, x: number): number {
  const first = points[0];
  const last = points[points.length - 1];
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  const next = points.findIndex(([pointX]) => pointX > x);
  const [fromX, fromY] = points[next - 1];
  const [toX, toY] = points[next];
  return lerp(fromY, toY, (x - fromX) / (toX - fromX));
}

export function rampShare(x: number, start: number, end: number): number {
  return clamp((x - start) / (end - start), 0, 1);
}
