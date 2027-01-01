import { lerp } from '@core/math';

export type Knot = readonly [at: number, value: number];
export type Knots = readonly Knot[];
export type Curve = (at: number) => number;

const HALVINGS = 50;

function segmentOf(knots: Knots, x: number): number {
  let low = 0;
  let high = knots.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (knots[middle][0] <= x) low = middle;
    else high = middle;
  }
  return low;
}

export function valueAt(knots: Knots, x: number): number {
  const [first, last] = [knots[0], knots[knots.length - 1]];
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  const at = segmentOf(knots, x);
  const [[start, from], [end, to]] = [knots[at], knots[at + 1]];
  return lerp(from, to, (x - start) / (end - start));
}

function slopesOf(knots: Knots): readonly number[] {
  const widths = knots.slice(1).map(([at], index) => at - knots[index][0]);
  const rises = knots.slice(1).map(([, value], index) => (value - knots[index][1]) / widths[index]);
  return knots.map((_, index) => {
    if (index === 0) return rises[0];
    if (index === knots.length - 1) return rises[index - 1];
    const [before, after] = [rises[index - 1], rises[index]];
    if (before * after <= 0) return 0;
    const [near, far] = [widths[index - 1], widths[index]];
    const [one, other] = [2 * far + near, far + 2 * near];
    return (one + other) / (one / before + other / after);
  });
}

export function smoothCurve(knots: Knots): Curve {
  const slopes = slopesOf(knots);
  const [first, last] = [knots[0], knots[knots.length - 1]];
  return (x) => {
    if (x <= first[0]) return first[1];
    if (x >= last[0]) return last[1];
    const at = segmentOf(knots, x);
    const [[start, from], [end, to]] = [knots[at], knots[at + 1]];
    const wide = end - start;
    const share = (x - start) / wide;
    const left = 1 - share;
    return (
      from * (1 + 2 * share) * left ** 2 +
      to * (3 - 2 * share) * share ** 2 +
      wide * share * left * (slopes[at] * left - slopes[at + 1] * share)
    );
  };
}

export function rootOf(curve: Curve, value: number, from: number, to: number): number {
  let [low, high] = [from, to];
  for (let step = 0; step < HALVINGS; step += 1) {
    const middle = (low + high) / 2;
    if (curve(middle) < value) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}
