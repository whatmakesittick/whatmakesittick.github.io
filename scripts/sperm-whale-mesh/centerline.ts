const AXES = 3;
const KERNEL_WIDTH = 1.5;

export interface Point2 {
  x: number;
  y: number;
}

export interface Sampling {
  readonly shares: readonly number[];
  readonly upper: readonly (readonly [vertex: number, weight: number][])[];
  readonly lower: readonly (readonly [vertex: number, weight: number][])[];
}

export function shareOf(x: number, snoutX: number, lengthM: number): number {
  return (snoutX - x) / lengthM;
}

function halfWidths(rest: Float32Array, shares: Float32Array, count: number): Float32Array {
  const widths = new Float32Array(count + 1);
  for (let v = 0; v < shares.length; v++) {
    const bin = Math.min(count, Math.max(0, Math.round(shares[v] * count)));
    widths[bin] = Math.max(widths[bin], Math.abs(rest[v * AXES + 2]));
  }
  return widths;
}

export function createSampling(
  rest: Float32Array,
  shares: Float32Array,
  count: number,
  sagittalBand: number,
): Sampling {
  const widths = halfWidths(rest, shares, count);
  const width = KERNEL_WIDTH / count;
  const sampleShares = Array.from({ length: count + 1 }, (_, k) => k / count);
  const upper: [number, number][][] = [];
  const lower: [number, number][][] = [];
  sampleShares.forEach((share, k) => {
    const near: [number, number][] = [];
    let top = -Infinity;
    let bottom = Infinity;
    for (let v = 0; v < shares.length; v++) {
      const weight = 1 - Math.abs(shares[v] - share) / width;
      if (weight <= 0 || Math.abs(rest[v * AXES + 2]) > widths[k] * sagittalBand) continue;
      near.push([v, weight]);
      top = Math.max(top, rest[v * AXES + 1]);
      bottom = Math.min(bottom, rest[v * AXES + 1]);
    }
    const middle = (top + bottom) / 2;
    upper.push(near.filter(([v]) => rest[v * AXES + 1] >= middle));
    lower.push(near.filter(([v]) => rest[v * AXES + 1] < middle));
  });
  return { shares: sampleShares, upper, lower };
}

function weightedMean(
  positions: Float32Array,
  items: readonly (readonly [number, number])[],
): Point2 {
  let x = 0;
  let y = 0;
  let total = 0;
  for (const [v, weight] of items) {
    x += positions[v * AXES] * weight;
    y += positions[v * AXES + 1] * weight;
    total += weight;
  }
  return total > 0 ? { x: x / total, y: y / total } : { x: Number.NaN, y: Number.NaN };
}

export function centerline(positions: Float32Array, sampling: Sampling): Point2[] {
  const points = sampling.shares.map((_, k) => {
    const top = weightedMean(positions, sampling.upper[k]);
    const bottom = weightedMean(positions, sampling.lower[k]);
    return { x: (top.x + bottom.x) / 2, y: (top.y + bottom.y) / 2 };
  });
  return fillGaps(points);
}

function fillGaps(points: Point2[]): Point2[] {
  const valid = points.map((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  return points.map((point, k) => {
    if (valid[k]) return point;
    const before = valid.lastIndexOf(true, k);
    const after = valid.indexOf(true, k);
    if (before < 0) return points[after];
    if (after < 0) return points[before];
    const t = (k - before) / (after - before);
    return {
      x: points[before].x + (points[after].x - points[before].x) * t,
      y: points[before].y + (points[after].y - points[before].y) * t,
    };
  });
}

export function at(points: readonly Point2[], share: number): Point2 {
  const last = points.length - 1;
  const scaled = Math.min(last, Math.max(0, share * last));
  const k = Math.min(last - 1, Math.floor(scaled));
  const t = scaled - k;
  return {
    x: points[k].x + (points[k + 1].x - points[k].x) * t,
    y: points[k].y + (points[k + 1].y - points[k].y) * t,
  };
}

export function tangentAngle(points: readonly Point2[], share: number): number {
  const step = 1 / (points.length - 1);
  const ahead = at(points, Math.max(0, share - step));
  const behind = at(points, Math.min(1, share + step));
  return Math.atan2(ahead.y - behind.y, ahead.x - behind.x);
}

export function meanLine(lines: readonly (readonly Point2[])[]): Point2[] {
  return lines[0].map((_, k) => ({
    x: lines.reduce((sum, line) => sum + line[k].x, 0) / lines.length,
    y: lines.reduce((sum, line) => sum + line[k].y, 0) / lines.length,
  }));
}
