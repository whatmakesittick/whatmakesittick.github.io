import { neighbours } from './topology.ts';

const AXES = 3;
const SHRINK = 0.5;
const INFLATE = -0.53;

export interface SnoutSmoothing {
  readonly fullShare: number;
  readonly endShare: number;
  readonly passes: number;
  readonly keepRadiusM: number;
  readonly keepFadeM: number;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function smoothingWeights(
  positions: Float32Array,
  shares: Float32Array,
  keep: readonly number[],
  settings: SnoutSmoothing,
): Float32Array {
  return shares.map((share, v) => {
    const front = 1 - smoothstep(settings.fullShare, settings.endShare, share);
    const away = Math.hypot(
      positions[v * AXES] - keep[0],
      positions[v * AXES + 1] - keep[1],
      positions[v * AXES + 2] - keep[2],
    );
    return (
      front * smoothstep(settings.keepRadiusM, settings.keepRadiusM + settings.keepFadeM, away)
    );
  });
}

function relax(
  positions: Float32Array,
  links: readonly (readonly number[])[],
  weights: Float32Array,
  factor: number,
): void {
  const next = positions.slice();
  for (let v = 0; v < weights.length; v++) {
    if (weights[v] <= 0) continue;
    for (let axis = 0; axis < AXES; axis++) {
      let mean = 0;
      for (const u of links[v]) mean += positions[u * AXES + axis];
      mean /= links[v].length;
      next[v * AXES + axis] += (mean - positions[v * AXES + axis]) * factor * weights[v];
    }
  }
  positions.set(next);
}

export function smoothSnout(
  positions: Float32Array,
  indices: Uint32Array,
  shares: Float32Array,
  keep: readonly number[],
  settings: SnoutSmoothing,
): void {
  const links = neighbours(positions.length / AXES, indices);
  const weights = smoothingWeights(positions, shares, keep, settings);
  const front = frontX(positions);
  for (let pass = 0; pass < settings.passes; pass++) {
    relax(positions, links, weights, SHRINK);
    relax(positions, links, weights, INFLATE);
  }
  const excess = frontX(positions) - front;
  weights.forEach((weight, v) => (positions[v * AXES] -= excess * weight));
}

function frontX(positions: Float32Array): number {
  let front = -Infinity;
  for (let i = 0; i < positions.length; i += AXES) front = Math.max(front, positions[i]);
  return front;
}
