const AXES = 3;
const BINS = 200;
const FLUKE_START_SHARE = 0.88;
const FLIPPER_RANGE = [0.28, 0.55] as const;
const FLIPPER_CLEARANCE = 1.04;
const WIDTH_BAND_FLOOR = 0.45;

export interface Proportions {
  readonly lengthM: number;
  readonly depth: { readonly share: number; readonly at: number };
  readonly width: { readonly share: number; readonly at: number };
  readonly flukeSpanShare: number;
  readonly flipperLengthShare: number;
  readonly flipperRootAt: number;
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

function flipper(positions: Float32Array, shares: Float32Array, bins: Bin[], lengthM: number) {
  let root = { share: Infinity, x: 0, y: 0, z: 0 };
  const members: number[] = [];
  for (let v = 0; v < shares.length; v++) {
    const share = shares[v];
    if (share < FLIPPER_RANGE[0] || share > FLIPPER_RANGE[1]) continue;
    const bin = bins[Math.round(share * BINS)];
    const z = positions[v * AXES + 2];
    if (z <= bin.upperHalfWidth * FLIPPER_CLEARANCE) continue;
    if (positions[v * AXES + 1] > bin.bottom + (bin.top - bin.bottom) * WIDTH_BAND_FLOOR) continue;
    members.push(v);
    if (share < root.share) {
      root = { share, x: positions[v * AXES], y: positions[v * AXES + 1], z };
    }
  }
  let length = 0;
  for (const v of members) {
    length = Math.max(
      length,
      Math.hypot(
        positions[v * AXES] - root.x,
        positions[v * AXES + 1] - root.y,
        positions[v * AXES + 2] - root.z,
      ),
    );
  }
  return { lengthShare: length / lengthM, rootAt: root.share };
}

export function measureProportions(
  positions: Float32Array,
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
  const fin = flipper(positions, shares, bins, lengthM);
  return {
    lengthM,
    depth: { share: depth.value / lengthM, at: depth.at },
    width: { share: width.value / lengthM, at: width.at },
    flukeSpanShare: span / lengthM,
    flipperLengthShare: fin.lengthShare,
    flipperRootAt: fin.rootAt,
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

export function trunkMask(positions: Float32Array, shares: Float32Array): Uint8Array {
  const bins = sections(positions, shares);
  const mask = new Uint8Array(shares.length);
  for (let v = 0; v < shares.length; v++) {
    const share = shares[v];
    const bin = bins[Math.round(Math.min(1, Math.max(0, share)) * BINS)];
    const lateral = Math.abs(positions[v * AXES + 2]) > bin.upperHalfWidth * FLIPPER_CLEARANCE;
    mask[v] = share > FLIPPER_RANGE[0] && share < FLIPPER_RANGE[1] && lateral ? 0 : 1;
  }
  return mask;
}
