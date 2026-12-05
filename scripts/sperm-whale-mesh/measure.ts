const AXES = 3;
const BINS = 200;
const FLUKE_START_SHARE = 0.88;
const FLIPPER_RANGE = [0.28, 0.55] as const;
const WIDTH_BAND_FLOOR = 0.45;
const FLUKE_CLEARANCE = 1.3;
const THIN_GAP_M = 0.18;
const THIN_FACING = -0.6;

export interface Proportions {
  readonly lengthM: number;
  readonly depth: { readonly share: number; readonly at: number };
  readonly width: { readonly share: number; readonly at: number };
  readonly flukeSpanShare: number;
  readonly flipperSpanShare: number;
}

interface Bin {
  top: number;
  bottom: number;
  upperHalfWidth: number;
}

function sections(positions: Float32Array, shares: Float32Array): Bin[] {
  const bins = Array.from({ length: BINS + 1 }, () => ({
    top: -Infinity,
    bottom: Infinity,
    upperHalfWidth: 0,
  }));
  const narrow = new Float32Array(BINS + 1).fill(Infinity);
  for (let v = 0; v < shares.length; v++) {
    const bin = Math.round(Math.min(1, Math.max(0, shares[v])) * BINS);
    narrow[bin] = Math.min(narrow[bin], Math.abs(positions[v * AXES + 2]));
  }
  for (let v = 0; v < shares.length; v++) {
    const bin = Math.round(Math.min(1, Math.max(0, shares[v])) * BINS);
    const y = positions[v * AXES + 1];
    const z = Math.abs(positions[v * AXES + 2]);
    if (z <= narrow[bin] + 0.05) {
      bins[bin].top = Math.max(bins[bin].top, y);
      bins[bin].bottom = Math.min(bins[bin].bottom, y);
    }
  }
  for (let v = 0; v < shares.length; v++) {
    const bin = Math.round(Math.min(1, Math.max(0, shares[v])) * BINS);
    const { top, bottom } = bins[bin];
    if (positions[v * AXES + 1] >= bottom + (top - bottom) * WIDTH_BAND_FLOOR) {
      bins[bin].upperHalfWidth = Math.max(
        bins[bin].upperHalfWidth,
        Math.abs(positions[v * AXES + 2]),
      );
    }
  }
  return bins;
}

function peak(values: readonly number[], limit: number): { value: number; at: number } {
  let best = 0;
  values.forEach((value, k) => {
    if (k / BINS <= limit && value > values[best]) best = k;
  });
  return { value: values[best], at: best / BINS };
}

function flipperSpan(positions: Float32Array, regions: Uint8Array): number {
  const members: number[] = [];
  for (let v = 0; v < regions.length / REGION_CHANNELS; v++) {
    if (regions[v * REGION_CHANNELS] && positions[v * AXES + 2] > 0) members.push(v);
  }
  let span = 0;
  for (const a of members) {
    for (const b of members) {
      span = Math.max(
        span,
        Math.hypot(
          positions[a * AXES] - positions[b * AXES],
          positions[a * AXES + 1] - positions[b * AXES + 1],
          positions[a * AXES + 2] - positions[b * AXES + 2],
        ),
      );
    }
  }
  return span;
}

export function measureProportions(
  positions: Float32Array,
  indices: Uint32Array,
  shares: Float32Array,
  lengthM: number,
): Proportions {
  const bins = sections(positions, shares);
  const depth = peak(
    bins.map((bin) => (Number.isFinite(bin.top) ? bin.top - bin.bottom : 0)),
    FLUKE_START_SHARE,
  );
  const width = peak(
    bins.map((bin) => bin.upperHalfWidth * 2),
    FLUKE_START_SHARE,
  );
  let span = 0;
  for (let v = 0; v < shares.length; v++) {
    if (shares[v] > FLUKE_START_SHARE) span = Math.max(span, Math.abs(positions[v * AXES + 2]) * 2);
  }
  const fin = flipperSpan(positions, regionsOf(positions, indices, shares)) / lengthM;
  return {
    lengthM,
    depth: { share: depth.value / lengthM, at: depth.at },
    width: { share: width.value / lengthM, at: width.at },
    flukeSpanShare: span / lengthM,
    flipperSpanShare: fin,
  };
}

export function centroidShare(positions: Float32Array, snoutX: number, lengthM: number): number {
  let sum = 0;
  for (let i = 0; i < positions.length; i += AXES) sum += positions[i];
  return (snoutX - sum / (positions.length / AXES)) / lengthM;
}

export function shareRange(
  positions: Float32Array,
  snoutX: number,
  lengthM: number,
): readonly [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < positions.length; i += AXES) {
    const share = (snoutX - positions[i]) / lengthM;
    min = Math.min(min, share);
    max = Math.max(max, share);
  }
  return [min, max];
}

export const REGION_CHANNELS = 2;

export function vertexNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += AXES) {
    const [a, b, c] = [indices[t] * AXES, indices[t + 1] * AXES, indices[t + 2] * AXES];
    const e1 = [0, 1, 2].map((i) => positions[b + i] - positions[a + i]);
    const e2 = [0, 1, 2].map((i) => positions[c + i] - positions[a + i]);
    const n = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    for (const corner of [a, b, c]) for (let i = 0; i < AXES; i++) normals[corner + i] += n[i];
  }
  for (let i = 0; i < normals.length; i += AXES) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    for (let k = 0; k < AXES; k++) normals[i + k] /= length;
  }
  return normals;
}

function thinVertices(
  positions: Float32Array,
  normals: Float32Array,
  members: readonly number[],
): Set<number> {
  const thin = new Set<number>();
  for (const v of members) {
    for (const u of members) {
      if (u === v) continue;
      const gap = Math.hypot(
        positions[u * AXES] - positions[v * AXES],
        positions[u * AXES + 1] - positions[v * AXES + 1],
        positions[u * AXES + 2] - positions[v * AXES + 2],
      );
      if (gap > THIN_GAP_M) continue;
      const facing =
        normals[u * AXES] * normals[v * AXES] +
        normals[u * AXES + 1] * normals[v * AXES + 1] +
        normals[u * AXES + 2] * normals[v * AXES + 2];
      if (facing < THIN_FACING) {
        thin.add(v);
        break;
      }
    }
  }
  return thin;
}

export function regionsOf(
  positions: Float32Array,
  indices: Uint32Array,
  shares: Float32Array,
): Uint8Array {
  const bins = sections(positions, shares);
  const stock = bins[Math.round(FLUKE_START_SHARE * BINS)].upperHalfWidth * FLUKE_CLEARANCE;
  const normals = vertexNormals(positions, indices);
  const candidates: number[] = [];
  shares.forEach((share, v) => {
    if (share > FLIPPER_RANGE[0] && share < FLIPPER_RANGE[1]) candidates.push(v);
  });
  const flippers = thinVertices(positions, normals, candidates);
  const regions = new Uint8Array(shares.length * REGION_CHANNELS);
  for (let v = 0; v < shares.length; v++) {
    const fluke = shares[v] > FLUKE_START_SHARE && Math.abs(positions[v * AXES + 2]) > stock;
    regions[v * REGION_CHANNELS] = flippers.has(v) ? 1 : 0;
    regions[v * REGION_CHANNELS + 1] = fluke ? 1 : 0;
  }
  return regions;
}

export function trunkMask(
  positions: Float32Array,
  indices: Uint32Array,
  shares: Float32Array,
): Uint8Array {
  const regions = regionsOf(positions, indices, shares);
  return shares.map((_, v) => (regions[v * REGION_CHANNELS] ? 0 : 1));
}
