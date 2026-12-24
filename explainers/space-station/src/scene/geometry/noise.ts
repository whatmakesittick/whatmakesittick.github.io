import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';

const LATTICE = 256;
const LAST = LATTICE - 1;
const ROWS_PER_STEP = 128;

export interface Octaves {
  readonly seed: number;
  readonly periodU: number;
  readonly periodV?: number;
  readonly octaves: number;
  readonly gain?: number;
  readonly ridged?: boolean;
}

export interface NoiseTile {
  readonly size: number;
  readonly values: Float32Array;
}

interface Lattice {
  readonly slopeU: Float32Array;
  readonly slopeV: Float32Array;
  readonly order: Uint8Array;
}

function lattice(seed: number): Lattice {
  const random = seededRandom(seed);
  const angles = Float32Array.from({ length: LATTICE }, () => random() * Math.PI * 2);
  return {
    slopeU: angles.map(Math.cos),
    slopeV: angles.map(Math.sin),
    order: Uint8Array.from({ length: LATTICE }, () => Math.floor(random() * LATTICE)),
  };
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

interface Layer {
  readonly seed: number;
  readonly periodU: number;
  readonly periodV: number;
  readonly weight: number;
  readonly ridged: boolean;
}

function* addLayer({ size, values }: NoiseTile, layer: Layer): Steps<void> {
  const { slopeU, slopeV, order } = lattice(layer.seed);
  const { periodU, periodV, weight, ridged } = layer;
  const near = new Uint8Array(size);
  const next = new Uint8Array(size);
  const left = new Float32Array(size);
  const ease = new Float32Array(size);
  for (let x = 0; x < size; x += 1) {
    const at = ((x + 0.5) / size) * periodU;
    const cell = Math.floor(at);
    near[x] = order[cell & LAST];
    next[x] = order[((cell + 1) % periodU) & LAST];
    left[x] = at - cell;
    ease[x] = fade(at - cell);
  }
  for (let y = 0; y < size; y += 1) {
    const at = ((y + 0.5) / size) * periodV;
    const cell = Math.floor(at);
    const below = (cell + 1) % periodV;
    const dv = at - cell;
    const sv = fade(dv);
    const row = y * size;
    for (let x = 0; x < size; x += 1) {
      const du = left[x];
      const su = ease[x];
      const a = order[(near[x] + cell) & LAST];
      const b = order[(next[x] + cell) & LAST];
      const c = order[(near[x] + below) & LAST];
      const d = order[(next[x] + below) & LAST];
      const top =
        (slopeU[a] * du + slopeV[a] * dv) * (1 - su) + (slopeU[b] * (du - 1) + slopeV[b] * dv) * su;
      const bottom =
        (slopeU[c] * du + slopeV[c] * (dv - 1)) * (1 - su) +
        (slopeU[d] * (du - 1) + slopeV[d] * (dv - 1)) * su;
      const value = (top * (1 - sv) + bottom * sv) * Math.SQRT2;
      values[row + x] += weight * (ridged ? 1 - 2 * Math.abs(value) : value);
    }
    if (y % ROWS_PER_STEP === ROWS_PER_STEP - 1) yield;
  }
}

export function* noiseTile(size: number, noise: Octaves): Steps<NoiseTile> {
  const { seed, periodU, periodV = periodU, octaves, gain = 0.5, ridged = false } = noise;
  const tile = { size, values: new Float32Array(size * size) };
  const total = Array.from({ length: octaves }, (_, i) => gain ** i).reduce((a, b) => a + b);
  for (let i = 0; i < octaves; i += 1)
    yield* addLayer(tile, {
      seed: seed + i,
      periodU: periodU * 2 ** i,
      periodV: periodV * 2 ** i,
      weight: gain ** i / total,
      ridged,
    });
  return tile;
}

export function noiseAt({ size, values }: NoiseTile, u: number, v: number): number {
  const x = u * size - 0.5;
  const y = v * size - 0.5;
  const left = Math.floor(x);
  const top = Math.floor(y);
  const du = x - left;
  const dv = y - top;
  const wrap = (at: number): number => ((at % size) + size) % size;
  const [x0, x1, y0, y1] = [wrap(left), wrap(left + 1), wrap(top) * size, wrap(top + 1) * size];
  return (
    (values[y0 + x0] * (1 - du) + values[y0 + x1] * du) * (1 - dv) +
    (values[y1 + x0] * (1 - du) + values[y1 + x1] * du) * dv
  );
}
