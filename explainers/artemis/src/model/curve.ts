import { clamp, lerp } from '@core/math';

export type Row = readonly number[];
export type Curve = (x: number) => number;
export type Node = readonly [from: number, to: number];

function segmentOf(xs: readonly number[], x: number): number {
  let low = 0;
  let high = xs.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (xs[middle] <= x) low = middle;
    else high = middle;
  }
  return low;
}

function tangentsOf(steps: readonly number[], slopes: readonly number[]): number[] {
  const last = slopes.length;
  return Array.from({ length: last + 1 }, (_, index) => {
    if (index === 0) return slopes[0];
    if (index === last) return slopes[last - 1];
    const [before, after] = [slopes[index - 1], slopes[index]];
    if (before * after <= 0) return 0;
    const [left, right] = [steps[index - 1], steps[index]];
    return (3 * (left + right)) / ((2 * right + left) / before + (right + 2 * left) / after);
  });
}

export function hermite(
  share: number,
  span: number,
  [from, to]: Node,
  [slopeFrom, slopeTo]: Node,
): number {
  const rest = 1 - share;
  return (
    from * rest * rest * (1 + 2 * share) +
    slopeFrom * span * rest * rest * share +
    to * share * share * (3 - 2 * share) -
    slopeTo * span * share * share * rest
  );
}

export function pchip(rows: readonly Row[], column = 1): Curve {
  const xs = rows.map((row) => row[0]);
  const ys = rows.map((row) => row[column]);
  const steps = xs.slice(1).map((x, index) => x - xs[index]);
  const slopes = steps.map((step, index) => (ys[index + 1] - ys[index]) / step);
  const tangents = tangentsOf(steps, slopes);
  return (x) => {
    const inside = clamp(x, xs[0], xs[xs.length - 1]);
    const at = segmentOf(xs, inside);
    return hermite(
      (inside - xs[at]) / steps[at],
      steps[at],
      [ys[at], ys[at + 1]],
      [tangents[at], tangents[at + 1]],
    );
  };
}

export function line(nodes: readonly Node[]): Curve {
  const xs = nodes.map(([from]) => from);
  return (x) => {
    const inside = clamp(x, xs[0], xs[xs.length - 1]);
    const at = segmentOf(xs, inside);
    const [[start, from], [end, to]] = [nodes[at], nodes[at + 1]];
    return lerp(from, to, (inside - start) / (end - start));
  };
}

export function inverse(nodes: readonly Node[]): readonly Node[] {
  return nodes.map(([from, to]) => [to, from]);
}

export function cumulative(rate: Curve, from: number, to: number, steps: number): Curve {
  const step = (to - from) / steps;
  const sums = [0];
  for (let index = 0; index < steps; index += 1) {
    const start = from + index * step;
    sums.push(sums[index] + (step * (rate(start) + rate(start + step))) / 2);
  }
  return (x) => {
    const place = clamp((x - from) / step, 0, steps);
    const at = Math.min(steps - 1, Math.floor(place));
    return lerp(sums[at], sums[at + 1], place - at);
  };
}
