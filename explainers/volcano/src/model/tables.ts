import { lerp } from '@core/math';

export type Knot = readonly [at: number, value: number];
export type Knots = readonly Knot[];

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

export function inverse(knots: Knots): Knots {
  return knots.map(([at, value]) => [value, at]);
}

export function areaUnder(knots: Knots, to: number): number {
  return knots.slice(1).reduce((sum, [end], index) => {
    const [start, from] = knots[index];
    const until = Math.min(end, to);
    if (until <= start) return sum;
    return sum + ((until - start) * (from + valueAt(knots, until))) / 2;
  }, 0);
}
