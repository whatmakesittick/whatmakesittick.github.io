import { lerp } from '@core/math';

export type Sample = readonly [time: number, value: number];

export interface Curve {
  valueAt(time: number): number;
  slopeAt(time: number): number;
}

function secants(samples: readonly Sample[]): number[] {
  return samples
    .slice(1)
    .map(([time, value], index) => (value - samples[index][1]) / (time - samples[index][0]));
}

function tangents(samples: readonly Sample[]): number[] {
  const slopes = secants(samples);
  return samples.map((sample, index) => {
    if (index === 0) return slopes[0];
    if (index === samples.length - 1) return slopes[slopes.length - 1];
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before * after <= 0) return 0;
    const left = sample[0] - samples[index - 1][0];
    const right = samples[index + 1][0] - sample[0];
    const first = 2 * right + left;
    const second = right + 2 * left;
    return (first + second) / (first / before + second / after);
  });
}

function segmentAt(samples: readonly Sample[], time: number): number {
  let index = 0;
  while (index < samples.length - 2 && time > samples[index + 1][0]) index += 1;
  return index;
}

export function monotoneCubic(samples: readonly Sample[]): Curve {
  const slopes = tangents(samples);
  const first = samples[0][0];
  const last = samples[samples.length - 1][0];
  const piece = (time: number) => {
    const clamped = Math.min(Math.max(time, first), last);
    const index = segmentAt(samples, clamped);
    const [start, from] = samples[index];
    const [end, to] = samples[index + 1];
    const span = end - start;
    return { share: (clamped - start) / span, span, from, to, index };
  };
  return {
    valueAt(time) {
      const { share: s, span, from, to, index } = piece(time);
      const s2 = s * s;
      const s3 = s2 * s;
      return (
        (2 * s3 - 3 * s2 + 1) * from +
        (s3 - 2 * s2 + s) * span * slopes[index] +
        (-2 * s3 + 3 * s2) * to +
        (s3 - s2) * span * slopes[index + 1]
      );
    },
    slopeAt(time) {
      if (time < first || time > last) return 0;
      const { share: s, span, from, to, index } = piece(time);
      const s2 = s * s;
      return (
        ((6 * s2 - 6 * s) * from + (6 * s - 6 * s2) * to) / span +
        (3 * s2 - 4 * s + 1) * slopes[index] +
        (3 * s2 - 2 * s) * slopes[index + 1]
      );
    },
  };
}

export function tableAt(
  values: ArrayLike<number>,
  position: number,
  stride = 1,
  offset = 0,
): number {
  const index = Math.min(Math.floor(position), values.length / stride - 2);
  const at = index * stride + offset;
  return lerp(values[at], values[at + stride], position - index);
}
