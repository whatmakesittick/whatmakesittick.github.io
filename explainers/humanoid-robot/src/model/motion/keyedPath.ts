import { smoothstep } from '@core/math';
import { clampedVector } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import type { Point, Quat } from '../../ids';
import { blendPoint, blendQuat } from './keys';

export interface PathPose {
  readonly grasp: Point;
  readonly quaternion: Quat;
  readonly pole: Point;
}

export interface TurnWindow {
  readonly from: number;
  readonly to: number;
}

export interface KeyedPath {
  readonly keys: readonly Key<Point>[];
  readonly start: PathPose;
  readonly end: PathPose;
  readonly turn: TurnWindow;
  readonly lengths: readonly number[];
}

const TABLE_STEPS = 512;
const MIN_LENGTH = 1e-9;

function span(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

function unit(point: Point): Point {
  const length = Math.max(Math.hypot(...point), MIN_LENGTH);
  return [point[0] / length, point[1] / length, point[2] / length];
}

function runningShares(points: readonly Point[]): number[] {
  const runs = points.reduce<number[]>(
    (sums, point, i) => [...sums, i === 0 ? 0 : sums[i - 1] + span(points[i - 1], point)],
    [],
  );
  const total = Math.max(runs[runs.length - 1], MIN_LENGTH);
  return runs.map((run) => run / total);
}

function lengthTable(keys: readonly Key<Point>[]): number[] {
  const points = Array.from({ length: TABLE_STEPS + 1 }, (_, i) =>
    clampedVector(keys, i / TABLE_STEPS),
  );
  return runningShares(points);
}

function curveShare(lengths: readonly number[], share: number): number {
  let low = 0;
  let high = lengths.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (lengths[middle] <= share) low = middle;
    else high = middle;
  }
  const width = Math.max(lengths[high] - lengths[low], MIN_LENGTH);
  return (low + (share - lengths[low]) / width) / TABLE_STEPS;
}

export function keyedPath(
  start: PathPose,
  middle: readonly Point[],
  end: PathPose,
  turn: TurnWindow,
): KeyedPath {
  const points = [start.grasp, ...middle, end.grasp];
  const shares = runningShares(points);
  const keys = points.map((point, i): Key<Point> => [shares[i], point]);
  return { keys, start, end, turn, lengths: lengthTable(keys) };
}

export function alongPath(path: KeyedPath, progress: number): PathPose {
  const { keys, start, end, turn, lengths } = path;
  const share = smoothstep(progress, turn.from, turn.to);
  return {
    grasp: clampedVector(keys, curveShare(lengths, progress)),
    quaternion: blendQuat(start.quaternion, end.quaternion, share),
    pole: unit(blendPoint(start.pole, end.pole, share)),
  };
}
