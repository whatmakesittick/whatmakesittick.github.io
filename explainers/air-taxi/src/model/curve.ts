export type Knot = readonly [x: number, y: number];

export type Curve = (x: number) => number;

function slopes(xs: readonly number[], ys: readonly number[]): number[] {
  const count = xs.length;
  const widths = xs.slice(1).map((x, i) => x - xs[i]);
  const secants = widths.map((width, i) => (ys[i + 1] - ys[i]) / width);
  return xs.map((_, i) => {
    if (i === 0 || i === count - 1) return 0;
    const before = secants[i - 1];
    const after = secants[i];
    if (before * after <= 0) return 0;
    const near = 2 * widths[i] + widths[i - 1];
    const far = widths[i] + 2 * widths[i - 1];
    return (near + far) / (near / before + far / after);
  });
}

export function monotoneCurve(knots: readonly Knot[]): Curve {
  const xs = knots.map(([x]) => x);
  const ys = knots.map(([, y]) => y);
  const tangents = slopes(xs, ys);
  const last = knots.length - 1;
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[last]) return ys[last];
    let i = 0;
    while (x > xs[i + 1]) i += 1;
    const width = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / width;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * width * tangents[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * width * tangents[i + 1]
    );
  };
}

export interface CumulativeTable {
  readonly step: number;
  readonly values: Float64Array;
  at(x: number): number;
  total: number;
}

export function cumulativeIntegral(curve: Curve, length: number, step: number): CumulativeTable {
  const count = Math.ceil(length / step);
  const values = new Float64Array(count + 1);
  for (let i = 1; i <= count; i += 1) {
    const from = (i - 1) * step;
    const to = Math.min(i * step, length);
    values[i] =
      values[i - 1] + (curve(from) + 4 * curve((from + to) / 2) + curve(to)) * ((to - from) / 6);
  }
  const at = (x: number): number => {
    const position = Math.min(Math.max(x, 0), length) / step;
    const index = Math.min(Math.floor(position), count - 1);
    const share = Math.min(position - index, 1);
    return values[index] + (values[index + 1] - values[index]) * share;
  };
  return { step, values, at, total: values[count] };
}
