import { smoothstep, toRadians } from '@core/math';
import type { TailReading, Vec2, WindReading } from '../ids';
import { NOSE_RE, edgeRe } from './wind';

export type FieldShape = Pick<
  TailReading,
  'stretch' | 'cut' | 'island' | 'xLineRe' | 'plasmoidRe'
> &
  Pick<WindReading, 'noseRe'>;

export const EDGE_LEVEL = 0.2236;
export const SURFACE_RE = 1;

const DIPOLE_POWER = 1.5;
const LEAST_TAIL_RE = 0.5;
const AXIS_POWER = 5;
const SHEET = { base: 0.29, stretched: 0.05, falls: 0.0022 } as const;
const CUT_WIDTH_RE = 3.2;
const ISLAND_WIDTH_RE = 6;
const SHEET_HEIGHT = { base: 6, grows: 0.12 } as const;
const TAIL_STARTS_RE = { start: 3, end: 9 } as const;
const LOBE = { pull: 0.0222, stretched: 0.1, wide: 3.4, thins: 2.2, start: -11, end: 9 } as const;
const DAY = { push: 6.9e-4, height: 14 } as const;
const TRUE_DIPOLE_RE = { start: 3, end: 7 } as const;

function bell(distance: number, width: number): number {
  return Math.exp(-((distance / width) ** 2));
}

function axisFlux(down: number, shape: FieldShape): number {
  const { stretch, cut, island, xLineRe, plasmoidRe } = shape;
  const sheet = (SHEET.base + SHEET.stretched * stretch) * (1 - SHEET.falls * down);
  return (
    -((down ** (-AXIS_POWER / 2) + sheet ** AXIS_POWER) ** (1 / AXIS_POWER)) +
    cut * bell(down - xLineRe, CUT_WIDTH_RE) -
    island * bell(down - plasmoidRe, ISLAND_WIDTH_RE)
  );
}

function lnCosh(value: number): number {
  const size = Math.abs(value);
  return size + Math.log1p(Math.exp(-2 * size)) - Math.LN2;
}

export function fluxAt(sunward: number, north: number, shape: FieldShape): number {
  const squeeze = NOSE_RE / shape.noseRe;
  const near = Math.hypot(sunward, north);
  const scale = 1 + (squeeze - 1) * smoothstep(near, TRUE_DIPOLE_RE.start, TRUE_DIPOLE_RE.end);
  const [x, z] = [sunward * scale, north * scale];
  const down = Math.max(-x, LEAST_TAIL_RE);
  const height = LOBE.wide - LOBE.thins * shape.stretch;
  const stretched =
    x > -TAIL_STARTS_RE.start
      ? 0
      : (axisFlux(down, shape) + down ** -0.5) *
        bell(z, SHEET_HEIGHT.base + SHEET_HEIGHT.grows * down) *
        smoothstep(-x, TAIL_STARTS_RE.start, TAIL_STARTS_RE.end);
  const lobes =
    LOBE.pull *
    (1 - LOBE.stretched * shape.stretch) *
    height *
    lnCosh(z / height) *
    smoothstep(-x, LOBE.start, LOBE.end);
  const day = DAY.push * Math.max(x, 0) ** 2 * bell(z, DAY.height);
  return x / Math.max(near * scale, 1e-6) ** DIPOLE_POWER + stretched + lobes - day;
}

const TILT_SINE = Math.sin(toRadians(18));
const HINGE_RE = 9;
const LEVEL_FROM = { start: 0.6, end: 1 } as const;
const FARTHEST_EDGE_RE = 400;

export function bendTail([sunward, north]: Vec2, noseRe: number): Vec2 {
  const reach = Math.max(Math.hypot(sunward, north), 1e-6);
  const edge = Math.min(edgeRe(noseRe, Math.atan2(north, sunward)), FARTHEST_EDGE_RE);
  const inside = 1 - smoothstep(reach / edge, LEVEL_FROM.start, LEVEL_FROM.end);
  const turn = inside * Math.asin(((TILT_SINE * HINGE_RE) / reach) * Math.tanh(reach / HINGE_RE));
  const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
  return [sunward * cosine - north * sine, sunward * sine + north * cosine];
}

export const FIELD_BOX = { sunward: 18, tailward: -62, north: 28 } as const;

const PROBE_STEP = 1e-3;
const STEP = { least: 0.06, most: 1, inTheSheet: 0.4, perRadius: 0.07 } as const;
const SHEET_NORTH_RE = 2.5;
const MOST_STEPS = 420;
const STEEP_ENOUGH = 1e-7;
const LARGEST_FIX = 0.3;

type Slope = readonly [bySunward: number, byNorth: number];

function slopeAt([x, z]: Vec2, shape: FieldShape): Slope {
  return [
    (fluxAt(x + PROBE_STEP, z, shape) - fluxAt(x - PROBE_STEP, z, shape)) / (2 * PROBE_STEP),
    (fluxAt(x, z + PROBE_STEP, shape) - fluxAt(x, z - PROBE_STEP, shape)) / (2 * PROBE_STEP),
  ];
}

function backToLevel(point: Vec2, [byX, byZ]: Slope, level: number, shape: FieldShape): Vec2 {
  const steepness = byX ** 2 + byZ ** 2;
  if (steepness < STEEP_ENOUGH) return point;
  const error = (fluxAt(point[0], point[1], shape) - level) / steepness;
  const [fixX, fixZ] = [error * byX, error * byZ];
  const size = Math.hypot(fixX, fixZ);
  const share = size > LARGEST_FIX ? LARGEST_FIX / size : 1;
  return [point[0] - fixX * share, point[1] - fixZ * share];
}

export type LineEnd = 'earth' | 'edge' | 'loop';

export interface FieldLine {
  readonly points: readonly Vec2[];
  readonly end: LineEnd;
}

function leaves([x, z]: Vec2): boolean {
  return x > FIELD_BOX.sunward || x < FIELD_BOX.tailward || Math.abs(z) > FIELD_BOX.north;
}

const LOOP_CLOSES_RE = 0.6;
const LEAST_LOOP_STEPS = 8;

export function traceLevel(start: Vec2, sense: 1 | -1, shape: FieldShape): FieldLine {
  const level = fluxAt(start[0], start[1], shape);
  const points: Vec2[] = [start];
  let point = start;
  let slope = slopeAt(start, shape);
  for (let step = 1; step <= MOST_STEPS; step += 1) {
    const [byX, byZ] = slope;
    const size = Math.max(Math.hypot(byX, byZ), STEEP_ENOUGH);
    const reach = Math.hypot(point[0], point[1]);
    const most = Math.abs(point[1]) < SHEET_NORTH_RE ? STEP.inTheSheet : STEP.most;
    const length = Math.min(Math.max(reach * STEP.perRadius, STEP.least), most) * sense;
    const ahead: Vec2 = [point[0] + (length * byZ) / size, point[1] - (length * byX) / size];
    slope = slopeAt(ahead, shape);
    point = backToLevel(ahead, slope, level, shape);
    points.push(point);
    if (Math.hypot(point[0], point[1]) < SURFACE_RE) return { points, end: 'earth' };
    if (leaves(point)) return { points, end: 'edge' };
    const home = Math.hypot(point[0] - start[0], point[1] - start[1]);
    if (step > LEAST_LOOP_STEPS && home < LOOP_CLOSES_RE) return { points, end: 'loop' };
  }
  return { points, end: 'edge' };
}

export interface Foot {
  readonly side: 'day' | 'night';
  readonly fromPoleDeg: number;
}

const DAY_FEET_DEG = [4, 8, 13.7, 15.4, 17.5, 20.5, 25, 31] as const;
const NIGHT_FEET_DEG = [
  3, 6, 9, 12, 14.5, 16.6, 17.4, 18, 18.5, 19, 19.4, 19.8, 20.4, 21.2, 22.5, 25, 29, 35,
] as const;

export const FEET: readonly Foot[] = [
  ...DAY_FEET_DEG.map((fromPoleDeg): Foot => ({ side: 'day', fromPoleDeg })),
  ...NIGHT_FEET_DEG.map((fromPoleDeg): Foot => ({ side: 'night', fromPoleDeg })),
];

const JUST_OUTSIDE = 1.02;

function footPoint({ side, fromPoleDeg }: Foot, hemisphere: 1 | -1): Vec2 {
  const angle = toRadians(fromPoleDeg);
  const sunward = side === 'day' ? 1 : -1;
  return [JUST_OUTSIDE * sunward * Math.sin(angle), JUST_OUTSIDE * hemisphere * Math.cos(angle)];
}

function outward(from: Vec2, shape: FieldShape): 1 | -1 {
  const [byX, byZ] = slopeAt(from, shape);
  return byZ * from[0] - byX * from[1] > 0 ? 1 : -1;
}

export interface FootLine extends FieldLine {
  readonly foot: Foot;
  readonly hemisphere: 1 | -1;
}

export function footLines(foot: Foot, shape: FieldShape): readonly FootLine[] {
  const from = (hemisphere: 1 | -1): FootLine => {
    const start = footPoint(foot, hemisphere);
    return { ...traceLevel(start, outward(start, shape), shape), foot, hemisphere };
  };
  const north = from(1);
  return north.end === 'earth' ? [north] : [north, from(-1)];
}

const LOOP_SHARES = [0.2, 0.45, 0.75] as const;
const HALVINGS = 24;
const LEAST_ISLAND = 1e-3;

export function plasmoidLoops(shape: FieldShape): readonly FieldLine[] {
  const middle = -shape.plasmoidRe * (shape.noseRe / NOSE_RE);
  if (shape.island < LEAST_ISLAND || middle < FIELD_BOX.tailward) return [];
  const inside = fluxAt(middle, 0, shape);
  const rim = fluxAt(-shape.xLineRe * (shape.noseRe / NOSE_RE), 0, shape);
  return LOOP_SHARES.map((share) => {
    const level = inside + (rim - inside) * share;
    let [low, high] = [0, FIELD_BOX.north / 2];
    for (let count = 0; count < HALVINGS; count += 1) {
      const half = (low + high) / 2;
      if (fluxAt(middle, half, shape) < level) low = half;
      else high = half;
    }
    return traceLevel([middle, low], 1, shape);
  }).filter(({ end }) => end === 'loop');
}
