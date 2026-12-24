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

export function integrateKnots(knots: readonly Knot[], until: number): number {
  let total = 0;
  let [lastAt, lastValue] = [0, interpolateKnots(knots, 0)];
  const stops = knots.map(([at]) => at).filter((at) => at > 0 && at < until);
  for (const at of [...stops, until]) {
    const value = interpolateKnots(knots, at);
    total += ((lastValue + value) / 2) * (at - lastAt);
    [lastAt, lastValue] = [at, value];
  }
  return total;
}
