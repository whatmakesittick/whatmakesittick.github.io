import { at } from './centerline.ts';
import type { Point2 } from './centerline.ts';

const AXES = 3;
const SIX = 6;

export type ShareMap = (share: number) => number;

export function monotoneMap(points: readonly (readonly [number, number])[]): ShareMap {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const slopes = xs.slice(1).map((x, k) => (ys[k + 1] - ys[k]) / (x - xs[k]));
  const tangents = xs.map((_, k) => {
    if (k === 0) return slopes[0];
    if (k === xs.length - 1) return slopes[slopes.length - 1];
    const [a, b] = [slopes[k - 1], slopes[k]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (share) => {
    if (share <= xs[0]) return ys[0] + (share - xs[0]) * tangents[0];
    const last = xs.length - 1;
    if (share >= xs[last]) return ys[last] + (share - xs[last]) * tangents[last];
    let k = 0;
    while (share > xs[k + 1]) k++;
    const h = xs[k + 1] - xs[k];
    const t = (share - xs[k]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[k] +
      (t3 - 2 * t2 + t) * h * tangents[k] +
      (-2 * t3 + 3 * t2) * ys[k + 1] +
      (t3 - t2) * h * tangents[k + 1]
    );
  };
}

export function remapAlongAxis(positions: Float32Array, map: ShareMap, lengthM: number): void {
  for (let i = 0; i < positions.length; i += AXES) {
    const share = (lengthM / 2 - positions[i]) / lengthM;
    positions[i] = lengthM / 2 - map(share) * lengthM;
  }
}

export function scaleSections(
  positions: Float32Array,
  line: readonly Point2[],
  factor: number,
  lengthM: number,
): void {
  for (let i = 0; i < positions.length; i += AXES) {
    const share = (lengthM / 2 - positions[i]) / lengthM;
    const centre = at(line, Math.min(1, Math.max(0, share))).y;
    positions[i + 1] = centre + (positions[i + 1] - centre) * factor;
    positions[i + 2] *= factor;
  }
}

export function meshVolume(positions: Float32Array, indices: Uint32Array): number {
  let volume = 0;
  for (let t = 0; t < indices.length; t += AXES) {
    const a = indices[t] * AXES;
    const b = indices[t + 1] * AXES;
    const c = indices[t + 2] * AXES;
    volume +=
      positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1]) -
      positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c]) +
      positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c]);
  }
  return volume / SIX;
}
