import { smoothstep, toRadians } from '@core/math';
import type { TailReading, Vec2, WindReading } from '../ids';
import { NOSE_RE, edgeRe } from './wind';

export type FieldShape = Pick<
  TailReading,
  'stretch' | 'cut' | 'island' | 'xLineRe' | 'plasmoidRe'
> &
  Pick<WindReading, 'noseRe'>;

export const SURFACE_RE = 1;

const DIPOLE_POWER = 1.5;
const AXIS_POWER = 5;
const SHEET = { base: 0.29, stretched: 0.05, falls: 0.0022 } as const;
const CUT_WIDTH_RE = 3.2;
const ISLAND_WIDTH_RE = 6;
const SHEET_HEIGHT = { base: 6, grows: 0.12 } as const;
const TAIL_STARTS_RE = { start: 3, end: 9 } as const;
const LOBE = { pull: 0.0222, stretched: 0.1, wide: 3.4, thins: 2.2, start: -11, end: 9 } as const;
const DAY = { push: 6.9e-4, height: 14 } as const;
const TRUE_DIPOLE_RE = { start: 3, end: 7 } as const;

interface Derived {
  readonly shape: FieldShape;
  readonly squeeze: number;
  readonly sheet: number;
  readonly lobeHeight: number;
  readonly lobePull: number;
}

function derive(shape: FieldShape): Derived {
  const { stretch, noseRe } = shape;
  return {
    shape,
    squeeze: NOSE_RE / noseRe - 1,
    sheet: SHEET.base + SHEET.stretched * stretch,
    lobeHeight: LOBE.wide - LOBE.thins * stretch,
    lobePull: LOBE.pull * (1 - LOBE.stretched * stretch),
  };
}

const at = { flux: 0, bySunward: 0, byNorth: 0 };
const ramp = { share: 0, slope: 0 };

function rise(value: number, start: number, end: number): void {
  const share = Math.min(Math.max((value - start) / (end - start), 0), 1);
  ramp.share = share * share * (3 - 2 * share);
  ramp.slope = (6 * share * (1 - share)) / (end - start);
}

const axis = { flux: 0, slope: 0 };

function followAxis(down: number, { shape, sheet }: Derived): void {
  const { cut, island, xLineRe, plasmoidRe } = shape;
  const root = Math.sqrt(down);
  const dipole = 1 / (down * down * root);
  const thick = sheet * (1 - SHEET.falls * down);
  const fourth = thick ** 4;
  const sum = dipole + fourth * thick;
  const joined = sum ** (1 / AXIS_POWER);
  const fromX = (down - xLineRe) / CUT_WIDTH_RE;
  const fromHeart = (down - plasmoidRe) / ISLAND_WIDTH_RE;
  const opened = cut * Math.exp(-fromX * fromX);
  const looped = island * Math.exp(-fromHeart * fromHeart);
  axis.flux = 1 / root - joined + opened - looped;
  axis.slope =
    -0.5 / (down * root) +
    (joined / sum) * (0.5 * (dipole / down) + sheet * SHEET.falls * fourth) -
    (2 * fromX * opened) / CUT_WIDTH_RE +
    (2 * fromHeart * looped) / ISLAND_WIDTH_RE;
}

function addTail(x: number, z: number, derived: Derived): void {
  followAxis(-x, derived);
  rise(-x, TAIL_STARTS_RE.start, TAIL_STARTS_RE.end);
  const wide = SHEET_HEIGHT.base - SHEET_HEIGHT.grows * x;
  const high = z / wide;
  const bell = Math.exp(-high * high);
  const whole = axis.flux * bell * ramp.share;
  at.flux += whole;
  at.bySunward -=
    bell * (axis.slope * ramp.share + axis.flux * ramp.slope) +
    (2 * whole * high * high * SHEET_HEIGHT.grows) / wide;
  at.byNorth -= (2 * whole * high) / wide;
}

function addLobes(x: number, z: number, { lobeHeight, lobePull }: Derived): void {
  rise(-x, LOBE.start, LOBE.end);
  const size = Math.abs(z) / lobeHeight;
  const fades = Math.exp(-2 * size);
  const lnCosh = size + Math.log1p(fades) - Math.LN2;
  at.flux += lobePull * lobeHeight * lnCosh * ramp.share;
  at.bySunward -= lobePull * lobeHeight * lnCosh * ramp.slope;
  at.byNorth += (lobePull * ramp.share * Math.sign(z) * (1 - fades)) / (1 + fades);
}

function addDay(x: number, z: number): void {
  const high = z / DAY.height;
  const push = DAY.push * x * Math.exp(-high * high);
  at.flux -= push * x;
  at.bySunward -= 2 * push;
  at.byNorth += (2 * push * x * high) / DAY.height;
}

function look(sunward: number, north: number, derived: Derived): void {
  const near = Math.max(Math.sqrt(sunward * sunward + north * north), 1e-6);
  rise(near, TRUE_DIPOLE_RE.start, TRUE_DIPOLE_RE.end);
  const scale = 1 + derived.squeeze * ramp.share;
  const grows = (derived.squeeze * ramp.slope) / near;
  const [x, z] = [sunward * scale, north * scale];
  const reach = near * scale;
  const pull = 1 / (reach * Math.sqrt(reach));
  const bends = (DIPOLE_POWER * x * pull) / (reach * reach);
  at.flux = x * pull;
  at.bySunward = pull - bends * x;
  at.byNorth = -bends * z;
  if (x < -TAIL_STARTS_RE.start) addTail(x, z, derived);
  if (-x > LOBE.start) addLobes(x, z, derived);
  if (x > 0) addDay(x, z);
  const { bySunward, byNorth } = at;
  const along = grows * (bySunward * sunward + byNorth * north);
  at.bySunward = bySunward * scale + along * sunward;
  at.byNorth = byNorth * scale + along * north;
}

export function fluxAt(sunward: number, north: number, shape: FieldShape): number {
  look(sunward, north, derive(shape));
  return at.flux;
}

const TILT_SINE = Math.sin(toRadians(18));
const HINGE_RE = 9;
const LEVEL_FROM = { start: 0.6, end: 1 } as const;
const FARTHEST_EDGE_RE = 400;

function turned(sunward: number, north: number, sine: number): Vec2 {
  const cosine = Math.sqrt(1 - sine * sine);
  return [sunward * cosine - north * sine, sunward * sine + north * cosine];
}

export function bendTail([sunward, north]: Vec2, noseRe: number): Vec2 {
  const reach = Math.max(Math.sqrt(sunward * sunward + north * north), 1e-6);
  const sine = ((TILT_SINE * HINGE_RE) / reach) * Math.tanh(reach / HINGE_RE);
  if (reach <= noseRe * LEVEL_FROM.start) return turned(sunward, north, sine);
  const edge = Math.min(edgeRe(noseRe, Math.atan2(north, sunward)), FARTHEST_EDGE_RE);
  const inside = 1 - smoothstep(reach / edge, LEVEL_FROM.start, LEVEL_FROM.end);
  return turned(sunward, north, inside === 1 ? sine : Math.sin(inside * Math.asin(sine)));
}

export const FIELD_BOX = { sunward: 18, tailward: -62, north: 28 } as const;

const STEP = { least: 0.06, most: 1, inTheSheet: 0.4, perRadius: 0.07 } as const;
const SHEET_NORTH_RE = 2.5;
const SHARP_TURN = { leastAlike: 0.98, finestRe: 0.03 } as const;
const MOST_STEPS = 520;
const STEEP_ENOUGH = 1e-7;
const LARGEST_FIX = 0.3;

function backToLevel(ahead: Vec2, level: number): Vec2 {
  const { flux, bySunward, byNorth } = at;
  const steepness = bySunward * bySunward + byNorth * byNorth;
  if (steepness < STEEP_ENOUGH) return ahead;
  const error = (flux - level) / steepness;
  const size = Math.abs(error) * Math.sqrt(steepness);
  const fix = size > LARGEST_FIX ? (error * LARGEST_FIX) / size : error;
  return [ahead[0] - fix * bySunward, ahead[1] - fix * byNorth];
}

function stepped([x, z]: Vec2, share: number, byX: number, byZ: number): Vec2 {
  return [x + share * byZ, z - share * byX];
}

function alikeHere(byX: number, byZ: number): number {
  const { bySunward, byNorth } = at;
  const sizes = Math.sqrt((byX * byX + byZ * byZ) * (bySunward ** 2 + byNorth ** 2));
  return (byX * bySunward + byZ * byNorth) / Math.max(sizes, STEEP_ENOUGH ** 2);
}

export type LineEnd = 'earth' | 'edge' | 'loop';

export interface FieldLine {
  readonly points: readonly Vec2[];
  readonly end: LineEnd;
}

function leaves([x, z]: Vec2): boolean {
  return x > FIELD_BOX.sunward || x < FIELD_BOX.tailward || Math.abs(z) > FIELD_BOX.north;
}

const LOOP_CLOSES = { withinRe: 0.3, alike: 0.5 } as const;

export function traceLevel(start: Vec2, sense: 1 | -1, shape: FieldShape): FieldLine {
  const derived = derive(shape);
  look(start[0], start[1], derived);
  const { flux: level, bySunward: firstByX, byNorth: firstByZ } = at;
  const points: Vec2[] = [start];
  let point = start;
  let reach = Math.hypot(start[0], start[1]);
  let hasTurned = false;
  for (let step = 1; step <= MOST_STEPS; step += 1) {
    const { bySunward: byX, byNorth: byZ } = at;
    const size = Math.max(Math.sqrt(byX * byX + byZ * byZ), STEEP_ENOUGH);
    const most = Math.abs(point[1]) < SHEET_NORTH_RE ? STEP.inTheSheet : STEP.most;
    let length = Math.min(Math.max(reach * STEP.perRadius, STEP.least), most);
    let ahead = stepped(point, (length * sense) / size, byX, byZ);
    look(ahead[0], ahead[1], derived);
    while (length > SHARP_TURN.finestRe && alikeHere(byX, byZ) < SHARP_TURN.leastAlike) {
      length /= 2;
      ahead = stepped(point, (length * sense) / size, byX, byZ);
      look(ahead[0], ahead[1], derived);
    }
    point = backToLevel(ahead, level);
    points.push(point);
    reach = Math.sqrt(point[0] * point[0] + point[1] * point[1]);
    if (reach < SURFACE_RE) return { points, end: 'earth' };
    if (leaves(point)) return { points, end: 'edge' };
    const home = Math.hypot(point[0] - start[0], point[1] - start[1]);
    const alike = alikeHere(firstByX, firstByZ);
    const isHome = home < Math.max(length, LOOP_CLOSES.withinRe) && alike > LOOP_CLOSES.alike;
    if (hasTurned && isHome) return { points, end: 'loop' };
    hasTurned ||= alike < -LOOP_CLOSES.alike;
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
  look(from[0], from[1], derive(shape));
  return at.byNorth * from[0] - at.bySunward * from[1] > 0 ? 1 : -1;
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
