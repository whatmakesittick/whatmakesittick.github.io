import { clamp, lerp } from '@core/math';

export type Key = readonly [at: number, value: number];

export type Curve = (at: number) => number;

const STEEPEST = 3;

function segmentOf(keys: readonly Key[], at: number): number {
  const next = keys.findIndex(([place]) => place >= at);
  return clamp(next < 0 ? keys.length - 1 : next, 1, keys.length - 1);
}

export function linearCurve(keys: readonly Key[]): Curve {
  return (at) => {
    const next = segmentOf(keys, at);
    const [[from, before], [to, after]] = [keys[next - 1], keys[next]];
    return lerp(before, after, clamp((at - from) / (to - from), 0, 1));
  };
}

function slopesOf(keys: readonly Key[]): number[] {
  const rises = keys
    .slice(1)
    .map(([at, value], index) => (value - keys[index][1]) / (at - keys[index][0]));
  return keys.map((_, index) => {
    const [before, after] = [rises[index - 1], rises[index]];
    if (before === undefined || after === undefined || before * after <= 0) return 0;
    const middle = (before + after) / 2;
    const most = STEEPEST * Math.min(Math.abs(before), Math.abs(after));
    return Math.sign(middle) * Math.min(Math.abs(middle), most);
  });
}

export function smoothCurve(keys: readonly Key[]): Curve {
  const slopes = slopesOf(keys);
  return (at) => {
    const next = segmentOf(keys, at);
    const [[from, before], [to, after]] = [keys[next - 1], keys[next]];
    const span = to - from;
    const share = clamp((at - from) / span, 0, 1);
    const [square, cube] = [share ** 2, share ** 3];
    return (
      before * (2 * cube - 3 * square + 1) +
      after * (3 * square - 2 * cube) +
      span * slopes[next - 1] * (cube - 2 * square + share) +
      span * slopes[next] * (cube - square)
    );
  };
}
