export type Knot = readonly [at: number, value: number];

export function interpolateKnots(knots: readonly Knot[], at: number): number {
  const first = knots[0];
  const last = knots[knots.length - 1];
  if (at <= first[0]) return first[1];
  if (at >= last[0]) return last[1];
  const upper = knots.findIndex(([knotAt]) => knotAt >= at);
  const [fromAt, from] = knots[upper - 1];
  const [toAt, to] = knots[upper];
  return from + ((to - from) * (at - fromAt)) / (toAt - fromAt);
}

export function slopeAt(knots: readonly Knot[], at: number): number {
  const next = knots.findIndex(([knotAt]) => knotAt > at);
  const upper = next === -1 ? knots.length - 1 : Math.max(next, 1);
  const [fromAt, from] = knots[upper - 1];
  const [toAt, to] = knots[upper];
  return (to - from) / (toAt - fromAt);
}
