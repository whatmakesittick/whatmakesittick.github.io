import { PROPELLER_SET_IDS, STATION_IDS } from '../ids';
import type { StationId } from '../ids';
import {
  FUSELAGE_STATIONS,
  INBOARD_NACELLE,
  PROPELLER_RADIUS_M,
  SPINNER_RADIUS_M,
  THRUST_SHARES,
  V_TAIL,
  WING,
  hoverHubs,
} from '../model';

export type PlanOffset = readonly [x: number, z: number];
type ScreenPoint = readonly [x: number, y: number];

export interface DiscSpot {
  station: StationId;
  cx: number;
  cy: number;
}

const UNITS_PER_M = 10;
const MARGIN_M = 0.12;
const COORDINATE_PRECISION = 100;
const SIDES = [-1, 1] as const;
const CROSS_HALF_SHARE = 0.32;
const RING_SHARE = 0.86;

export const DISC_RADIUS = round(PROPELLER_RADIUS_M * UNITS_PER_M);
export const HUB_RADIUS = round(SPINNER_RADIUS_M * UNITS_PER_M);
export const RING_RADIUS = round(DISC_RADIUS * RING_SHARE);
export const FULL_DISC_LOAD = Math.max(...PROPELLER_SET_IDS.flatMap((id) => THRUST_SHARES[id]));

function round(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

export function planPoint([x, z]: PlanOffset): ScreenPoint {
  return [round(z * UNITS_PER_M), round(-x * UNITS_PER_M)];
}

function pointText(point: PlanOffset): string {
  return planPoint(point).join(' ');
}

function polygonPath(points: readonly PlanOffset[]): string {
  return `${points.map((point, index) => `${index ? 'L' : 'M'}${pointText(point)}`).join(' ')} Z`;
}

function midpoint([ax, az]: PlanOffset, [bx, bz]: PlanOffset): PlanOffset {
  return [(ax + bx) / 2, (az + bz) / 2];
}

function smoothPath(points: readonly PlanOffset[]): string {
  const count = points.length;
  const start = midpoint(points[count - 1], points[0]);
  const curves = points.map(
    (point, index) =>
      `Q${pointText(point)} ${pointText(midpoint(point, points[(index + 1) % count]))}`,
  );
  return `M${pointText(start)} ${curves.join(' ')} Z`;
}

export const DISC_SPOTS: readonly DiscSpot[] = STATION_IDS.map((station) => {
  const [x, , z] = hoverHubs()[station];
  const [cx, cy] = planPoint([x, z]);
  return { station, cx, cy };
});

export function planViewBox(): string {
  const reach = PROPELLER_RADIUS_M + MARGIN_M;
  const hubs = Object.values(hoverHubs());
  const halfWidth = Math.max(...hubs.map(([, , z]) => Math.abs(z))) + reach;
  const front = Math.max(...hubs.map(([x]) => x)) + reach;
  const back = Math.min(...hubs.map(([x]) => x)) - reach;
  return [-halfWidth, -front, 2 * halfWidth, front - back]
    .map((value) => round(value * UNITS_PER_M))
    .join(' ');
}

export function fuselagePath(): string {
  const right = FUSELAGE_STATIONS.map(({ x, halfWidth }): PlanOffset => [x, halfWidth]);
  const left = [...right].reverse().map(([x, z]): PlanOffset => [x, -z]);
  return smoothPath([...right, ...left]);
}

export function wingPath(): string {
  const { rootLeadingEdge, tipLeadingEdge, trailingEdge, tipZ } = WING;
  return polygonPath([
    [rootLeadingEdge, 0],
    [tipLeadingEdge, tipZ],
    [trailingEdge, tipZ],
    [trailingEdge, -tipZ],
    [tipLeadingEdge, -tipZ],
  ]);
}

export function tailPath(): string {
  const { rootZ, tipZ, rootLeadingEdge, rootTrailingEdge, tipLeadingEdge, tipTrailingEdge } =
    V_TAIL;
  return SIDES.map((side) =>
    polygonPath([
      [rootLeadingEdge, side * rootZ],
      [tipLeadingEdge, side * tipZ],
      [tipTrailingEdge, side * tipZ],
      [rootTrailingEdge, side * rootZ],
    ]),
  ).join(' ');
}

function roundNosePath(z: number, front: number, back: number, radius: number): string {
  const [left, top] = planPoint([front - radius, z - radius]);
  const [right, bottom] = planPoint([back, z + radius]);
  const arc = round(radius * UNITS_PER_M);
  return `M${left} ${top} A${arc} ${arc} 0 0 1 ${right} ${top} L${right} ${bottom} L${left} ${bottom} Z`;
}

export function nacellePath(): string {
  const { front, back, z, radius } = INBOARD_NACELLE;
  return SIDES.map((side) => roundNosePath(side * z, front, back, radius)).join(' ');
}

export function crossPath(): string {
  const half = round(DISC_RADIUS * CROSS_HALF_SHARE);
  return `M${-half} ${-half} L${half} ${half} M${half} ${-half} L${-half} ${half}`;
}

export function loadRadius(load: number): number {
  const share = Math.min(Math.max(load / FULL_DISC_LOAD, 0), 1);
  return round(DISC_RADIUS * Math.sqrt(share));
}
