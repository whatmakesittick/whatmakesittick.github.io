import { clamp, lerp, smoothstep, toRadians, wrapInto } from '@core/math';
import type { Vec3 } from '../../../ids';
import { edgeRe } from '../../../model';
import { FIELD } from '../../../theme';
import { POINTS, TRAVELLERS } from '../constants';
import type { Flow } from '../flow';
import { toneOf } from '../lineSheet';
import type { LineSheet, Tone } from '../lineSheet';

export const WIND_ROWS = TRAVELLERS * 2;

const RANGE_RE = { from: -34, long: 78 } as const;
const TALL_RE = 32;
const ASIDE_SOUTH_RE = [0] as const;
const ASIDE_NORTH_RE = [3.4, -5.5, 7.5, -3.8, 10] as const;
const TOUCHES_AT = -0.62;
const SLIPS = { over: 0.9, to: 0.3 } as const;
const INNER = 40;
const FOOT_DEG = 11.4;
const FOOT_LEAN_DEG = 18;
const FOOT_RE = 1.02;
const FOOT_PULL = 1.33;
const EDGE_PULL = 1.2;
const TURNS_AT_DEG = 58;
const DAY_BULGE = { share: 0.35, from: 2.4, to: 0.6 } as const;
const ENDS_RE = { rise: 6, fall: 12 } as const;
const LEAST_RE = 0.02;
const CLOSE_TO_THE_AXIS_RE = 1e-3;
const LAST_ANGLE = 2.9;
const TALL_FADE_RE = 20;
const SPREADS = 1.6;
const HOT_POINTS = 9;
const WIDE = { wind: 1, open: 0.7 } as const;
const POWER = { wind: 0.62, open: 0.24 } as const;
const FLASH = { over: 0.35, gain: 3 } as const;

const YELLOW = toneOf(FIELD.windLine);
const VIOLET = toneOf(FIELD.open);
const HOT = toneOf(FIELD.snap);

function blend(from: Tone, to: Tone, share: number): Tone {
  return [lerp(from[0], to[0], share), lerp(from[1], to[1], share), lerp(from[2], to[2], share)];
}

function hermite(from: Vec3, out: Vec3, to: Vec3, into: Vec3, share: number): Vec3 {
  const [square, cube] = [share ** 2, share ** 3];
  const weights = [
    2 * cube - 3 * square + 1,
    cube - 2 * square + share,
    3 * square - 2 * cube,
    cube - square,
  ];
  return [0, 1, 2].map(
    (axis) =>
      from[axis] * weights[0] +
      out[axis] * weights[1] +
      to[axis] * weights[2] +
      into[axis] * weights[3],
  ) as [number, number, number];
}

type Way = 1 | -1;

const EDGE_FLARES = 0.6;
const JOINT = 5;
const HOLDS = 5;
const OVER_THE_SHIELD = 0.22;
const ROUNDED = 0.1;
const bent: Vec3[] = Array.from({ length: POINTS }, () => [0, 0, 0]);

function firstBeyond(joint: number, step: Way, reach: number): number {
  const [x, y, z] = bent[joint];
  let point = joint + step;
  while (point > 0 && point < POINTS - 1) {
    const [atX, atY, atZ] = bent[point];
    if (Math.hypot(atX - x, atY - y, atZ - z) > reach) break;
    point += step;
  }
  return point;
}

function roundOff(joint: number, reach: number): void {
  const [first, last] = [firstBeyond(joint, -1, reach), firstBeyond(joint, 1, reach)];
  const [from, corner, to] = [bent[first], bent[joint], bent[last]];
  for (let point = first + 1; point < last; point += 1) {
    const share = (point - first) / (last - first);
    const [start, middle, end] = [(1 - share) ** 2, 2 * share * (1 - share), share ** 2];
    bent[point] = [0, 1, 2].map(
      (axis) => from[axis] * start + corner[axis] * middle + to[axis] * end,
    ) as [number, number, number];
  }
}

interface Entry {
  readonly at: Vec3;
  readonly along: Vec3;
  readonly angle: number;
}

function entryAt(x: number, aside: number, north: number, noseRe: number): Entry {
  const wide = Math.max(Math.hypot(aside, north), CLOSE_TO_THE_AXIS_RE);
  const angle = Math.atan2(wide, -x);
  const reach = edgeRe(noseRe, angle);
  const [sine, cosine] = [Math.sin(angle), Math.cos(angle)];
  const grows = EDGE_FLARES * Math.tan(angle / 2);
  const [downTail, outward] = [sine - grows * cosine, cosine + grows * sine];
  const size = Math.hypot(downTail, outward);
  const [up, side] = [north / wide, aside / wide];
  return {
    at: [-reach * cosine, reach * sine * up, reach * sine * side],
    along: [downTail / size, (outward / size) * up, (outward / size) * side],
    angle,
  };
}

function innerPath({ at, along, angle }: Entry, way: Way, noseRe: number) {
  const foot = toRadians(FOOT_DEG);
  const lean = toRadians(FOOT_LEAN_DEG) * way;
  const from: Vec3 = [-Math.sin(foot - lean) * FOOT_RE, way * Math.cos(foot - lean) * FOOT_RE, 0];
  const away = Math.hypot(at[0] - from[0], at[1] - from[1], at[2]);
  const bulge = noseRe * DAY_BULGE.share * smoothstep(angle, DAY_BULGE.from, DAY_BULGE.to);
  const pull = away * FOOT_PULL;
  const out: Vec3 = [from[0] * pull - bulge, from[1] * pull, from[2] * pull];
  const turn = clamp((angle / toRadians(TURNS_AT_DEG)) * (Math.PI / 2), 0, Math.PI);
  const into = -Math.cos(turn) * away * EDGE_PULL;
  const arrives: Vec3 = [along[0] * into, along[1] * into, along[2] * into];
  return (share: number): Vec3 => hermite(from, out, at, arrives, share);
}

export interface WindLinesReading {
  readonly noseRe: number;
  readonly south: boolean;
  readonly travelRe: number;
  readonly power: number;
}

interface Traveller {
  readonly free: number;
  readonly aside: number;
  readonly touched: boolean;
  readonly slip: number;
  readonly flash: number;
  readonly strength: number;
}

function travellerAt(
  line: number,
  { noseRe, south, travelRe, power }: WindLinesReading,
): Traveller {
  const { from, long } = RANGE_RE;
  const free = from + wrapInto((line * long) / TRAVELLERS + travelRe, long);
  const pattern = south ? ASIDE_SOUTH_RE : ASIDE_NORTH_RE;
  const since = free / noseRe - TOUCHES_AT;
  const touched = south && since > 0;
  const rises = smoothstep(free, from, from + ENDS_RE.rise);
  const falls = smoothstep(free, from + long, from + long - ENDS_RE.fall);
  return {
    free,
    aside: pattern[line % pattern.length],
    touched,
    slip: touched ? SLIPS.to * smoothstep(since, 0, SLIPS.over) * noseRe : 0,
    flash: touched ? Math.exp(-since / FLASH.over) : 0,
    strength: power * rises * falls,
  };
}

function carriedBy(flow: Flow, { free, aside }: Traveller, noseRe: number) {
  return (north: number): Vec3 => {
    const impact = Math.max(Math.hypot(aside, north), CLOSE_TO_THE_AXIS_RE);
    const [x, wide] = flow.place(free / noseRe, impact / noseRe);
    const share = (wide * noseRe) / impact;
    return [x * noseRe, north * share, aside * share];
  };
}

function bendHalf(traveller: Traveller, way: Way, flow: Flow, noseRe: number): void {
  const parcel = carriedBy(flow, traveller, noseRe);
  const start = Math.max(traveller.slip, LEAST_RE);
  const inner = traveller.touched ? INNER : 0;
  const outside = (point: number) => (point - inner) / (POINTS - 1 - inner);
  const northOf = (share: number) => way * lerp(start, TALL_RE, share ** SPREADS);
  for (let point = inner; point < POINTS; point += 1) bent[point] = parcel(northOf(outside(point)));
  if (!traveller.touched) return;
  const [x, north, aside] = bent[inner];
  const entry = entryAt(x, aside, north, noseRe);
  const gap = [entry.at[0] - x, entry.at[1] - north, entry.at[2] - aside];
  for (let point = inner; point < POINTS; point += 1) {
    const held = Math.exp(-outside(point) * HOLDS);
    const place = bent[point];
    bent[point] = [place[0] + gap[0] * held, place[1] + gap[1] * held, place[2] + gap[2] * held];
  }
  const path = innerPath(entry, way, noseRe);
  for (let point = 0; point < inner; point += 1) bent[point] = path(point / inner);
  roundOff(inner, noseRe * ROUNDED);
}

function overTheShield([x, north]: Vec3, noseRe: number): number {
  const edge = edgeRe(noseRe, Math.min(Math.atan2(Math.abs(north), -x), LAST_ANGLE));
  return lerp(OVER_THE_SHIELD, 1, smoothstep(Math.hypot(x, north) / edge, 0.9, 1.04));
}

function drawHalf(sheet: LineSheet, row: number, traveller: Traveller, noseRe: number): void {
  const inner = traveller.touched ? INNER : 0;
  for (let point = 0; point < POINTS; point += 1) {
    const place = bent[point];
    const hot = Math.exp(-(((point - inner) / HOT_POINTS) ** 2)) * traveller.flash;
    const inside = inner ? smoothstep(point, inner + JOINT, inner - JOINT) : 0;
    const tall = 1 - smoothstep(Math.abs(place[1]), TALL_FADE_RE, TALL_RE);
    const seen = traveller.touched ? 1 : overTheShield(place, noseRe);
    const power = lerp(POWER.wind, POWER.open, inside) * (1 + hot * FLASH.gain);
    sheet.place(row, point, ...place, -1);
    sheet.paint(
      row,
      point,
      blend(blend(YELLOW, VIOLET, inside), HOT, hot),
      traveller.strength * tall * seen * power,
      lerp(WIDE.wind, WIDE.open, inside),
    );
  }
}

export function drawWindLines(
  sheet: LineSheet,
  first: number,
  flow: Flow,
  reading: WindLinesReading,
): void {
  for (let line = 0; line < TRAVELLERS; line += 1) {
    const traveller = travellerAt(line, reading);
    ([1, -1] as const).forEach((way, half) => {
      bendHalf(traveller, way, flow, reading.noseRe);
      drawHalf(sheet, first + line * 2 + half, traveller, reading.noseRe);
    });
  }
}
