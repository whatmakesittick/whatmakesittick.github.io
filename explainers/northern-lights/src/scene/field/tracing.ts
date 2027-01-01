import { lerp } from '@core/math';
import {
  FEET,
  FIELD_BOX,
  FIRST_LIGHT_S,
  NOSE_RE,
  SURFACE_RE,
  bendTail,
  fluxAt,
  footLines,
  traceLevel,
} from '../../model';
import type { FieldLine, FieldShape, FootLine } from '../../model';
import type { Vec2 } from '../../ids';

export type LineKind = 'closed' | 'open' | 'loop' | 'wind';

export interface TracedLine {
  readonly points: readonly Vec2[];
  readonly kind: LineKind;
  readonly hot: number;
  readonly beat: number;
  readonly night: boolean;
}

export const ROWS_A_FOOT = 3;
export const FIELD_ROWS = FEET.length * ROWS_A_FOOT;

const LEAST_CUT = 1e-5;
const HOT_LEVELS = 0.0045;
const BEAT_LEVELS = 0.03;
const AXIS_STEP_RE = 1;
const HALVINGS = 14;

interface Crossing {
  readonly at: number;
  readonly level: number;
  readonly strength: number;
  readonly axis: readonly number[];
}

function crossingOf(shape: FieldShape): Crossing | null {
  if (shape.cut < LEAST_CUT) return null;
  const at = (shape.xLineRe * shape.noseRe) / NOSE_RE;
  const steps = Math.ceil((-FIELD_BOX.tailward - at) / AXIS_STEP_RE);
  const axis = Array.from({ length: steps }, (_, step) =>
    fluxAt(-(at + step * AXIS_STEP_RE), 0, shape),
  );
  return { at, level: axis[0], strength: Math.min(shape.cut / 0.004, 1), axis };
}

function crossesBeyond({ at, axis }: Crossing, level: number, shape: FieldShape): number | null {
  const next = axis.findIndex((value) => value < level);
  if (next <= 0) return null;
  let [near, far] = [at + (next - 1) * AXIS_STEP_RE, at + next * AXIS_STEP_RE];
  for (let count = 0; count < HALVINGS; count += 1) {
    const middle = (near + far) / 2;
    if (fluxAt(-middle, 0, shape) < level) far = middle;
    else near = middle;
  }
  return (near + far) / 2;
}

function closedLoop({ points }: FieldLine): readonly Vec2[] {
  const seam = Math.floor(points.length / 4);
  return [...points.slice(seam), ...points.slice(0, seam + 1)];
}

function twinOf(level: number, crossing: Crossing, shape: FieldShape): FieldLine | null {
  const start = crossesBeyond(crossing, level, shape);
  if (start === null) return null;
  const one = traceLevel([-start, 0], 1, shape);
  if (one.end === 'loop') return { points: closedLoop(one), end: 'loop' };
  const other = traceLevel([-start, 0], -1, shape);
  return { points: [...other.points.slice(1).toReversed(), ...one.points], end: 'edge' };
}

function kindOf({ end }: FieldLine): LineKind {
  return end === 'earth' ? 'closed' : 'open';
}

function farthest({ points }: FieldLine): number {
  return points.reduce((most, [x]) => Math.max(most, -x), 0);
}

export function traceField(shape: FieldShape): readonly (TracedLine | null)[] {
  const crossing = crossingOf(shape);
  return FEET.flatMap((foot) => {
    const lines = footLines(foot, shape);
    const night = foot.side === 'night';
    const [first, second]: readonly FootLine[] = lines;
    const level = fluxAt(first.points[0][0], first.points[0][1], shape);
    const away = crossing && night ? (level - crossing.level) / HOT_LEVELS : Infinity;
    const [hot, beat] = [away, (away * HOT_LEVELS) / BEAT_LEVELS].map(
      (gap) => (crossing?.strength ?? 0) * Math.exp(-(gap ** 2)),
    );
    const isCut = crossing !== null && night && !second && farthest(first) < crossing.at + 0.5;
    const twin = isCut ? twinOf(level, crossing, shape) : null;
    const asTraced = (line: FieldLine, kind: LineKind): TracedLine => ({
      points: line.points,
      kind,
      hot,
      beat,
      night,
    });
    return [
      asTraced(first, kindOf(first)),
      second ? asTraced(second, kindOf(second)) : null,
      twin ? asTraced(twin, twin.end === 'loop' ? 'loop' : 'wind') : null,
    ];
  });
}

export function waveFrontRe(seconds: number, knotRe: number): number {
  return lerp(knotRe, SURFACE_RE, seconds / FIRST_LIGHT_S);
}

export function onTheStage(point: Vec2, noseRe: number): Vec2 {
  const [sunward, north] = bendTail(point, noseRe);
  return [-sunward, north];
}
