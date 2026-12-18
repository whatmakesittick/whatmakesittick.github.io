import { clamp, lerp, toRadians } from '@core/math';
import type { PodKind, Point, Side, StationId } from '../ids';
import { STATION_IDS } from '../ids';
import { linkagePose } from './linkage';
import { BLADE_ROOT_RADIUS_M, CG_ABOVE_WHEELS_M, PROPELLER_RADIUS_M } from './scale';

export interface StationSpec {
  readonly kind: PodKind;
  readonly side: Side;
  readonly turn: Side;
}

export const STATIONS: Readonly<Record<StationId, StationSpec>> = {
  1: { kind: 'tip', side: -1, turn: 1 },
  2: { kind: 'inboard', side: -1, turn: -1 },
  3: { kind: 'inboard', side: 1, turn: 1 },
  4: { kind: 'tip', side: 1, turn: -1 },
  5: { kind: 'tail', side: -1, turn: -1 },
  6: { kind: 'tail', side: 1, turn: 1 },
};

export interface PodSpec {
  readonly hinge: Point;
  readonly arm: number;
  readonly radius: number;
  readonly noseAhead: number;
  readonly tailBehind: number;
}

export const TIP_POD: PodSpec = {
  hinge: [0.15, 0.94, 5.575],
  arm: 1.15,
  radius: 0.255,
  noseAhead: 0.3,
  tailBehind: 0.62,
};
export const TAIL_POD: PodSpec = {
  hinge: [-2.4, 1.95, 2.31],
  arm: 0.55,
  radius: 0.178,
  noseAhead: 0.25,
  tailBehind: 0.5,
};
export const INBOARD_JOINT: Point = [1.65, 1.0, 2.31];

export const MOTOR_UNIT = { behindHub: 0.25, noseAhead: 0.3, radius: 0.24 } as const;

export const INBOARD_NACELLE = {
  axisY: 1.0,
  z: 2.31,
  radius: 0.22,
  noseRadius: 0.26,
  front: 1.84,
  back: -0.55,
  noseLength: 0.4,
} as const;

export const GROUND_Y = -CG_ABOVE_WHEELS_M;

export interface FuselageStation {
  readonly x: number;
  readonly halfWidth: number;
  readonly belly: number;
  readonly roof: number;
}

export const FUSELAGE_STATIONS: readonly FuselageStation[] = [
  { x: 2.95, halfWidth: 0.02, belly: -0.27, roof: -0.22 },
  { x: 2.9, halfWidth: 0.2, belly: -0.41, roof: 0.04 },
  { x: 2.8, halfWidth: 0.34, belly: -0.53, roof: 0.24 },
  { x: 2.65, halfWidth: 0.46, belly: -0.63, roof: 0.42 },
  { x: 2.45, halfWidth: 0.56, belly: -0.72, roof: 0.56 },
  { x: 2.2, halfWidth: 0.63, belly: -0.78, roof: 0.66 },
  { x: 1.9, halfWidth: 0.66, belly: -0.8, roof: 0.7 },
  { x: -0.6, halfWidth: 0.66, belly: -0.8, roof: 0.7 },
  { x: -2.0, halfWidth: 0.42, belly: -0.3, roof: 0.68 },
  { x: -3.5, halfWidth: 0.12, belly: 0.25, roof: 0.6 },
];

export const FUSELAGE_SECTION_EXPONENT = 2.5;

export const CANOPY = { front: 2.75, back: 0.8, sideFront: 1.6, sideBack: -0.4 } as const;

export const WING = {
  rootLeadingEdge: 1.45,
  tipLeadingEdge: 1.05,
  trailingEdge: 0.05,
  tipZ: 5.285,
  breakZ: 2.31,
  rootY: 0.55,
  innerDihedralDeg: 12,
  outerDihedralDeg: -2,
  rootThickness: 0.15,
  tipThickness: 0.12,
} as const;

export const V_TAIL = {
  rootZ: 0.12,
  rootY: 0.3,
  tipZ: 2.11,
  dihedralDeg: 37,
  rootLeadingEdge: -2.65,
  rootTrailingEdge: -3.5,
  tipLeadingEdge: -2.28,
  tipTrailingEdge: -2.83,
  thickness: 0.1,
  ruddervatorShare: 0.3,
} as const;

export const WHEEL_RADIUS_M = 0.2;

export interface Segment {
  readonly from: Point;
  readonly to: Point;
  readonly radius: number;
}

export const GEAR_SEGMENTS: readonly Segment[] = [
  { from: [2.0, -0.6, 0], to: [2.0, GROUND_Y + WHEEL_RADIUS_M, 0], radius: 0.07 },
  { from: [-0.2, -0.7, -0.55], to: [-0.55, GROUND_Y + WHEEL_RADIUS_M, -1.05], radius: 0.07 },
  { from: [-0.2, -0.7, 0.55], to: [-0.55, GROUND_Y + WHEEL_RADIUS_M, 1.05], radius: 0.07 },
];

export const BATTERY_PACKS: readonly Segment[] = [-1, 1].flatMap((side) => [
  { from: [0.95, 0.7, side * 0.7], to: [0.95, 0.92, side * 1.25], radius: 0.06 },
  { from: [0.95, 0.94, side * 1.45], to: [0.95, 1.02, side * 2.0], radius: 0.06 },
]);

export function sideOf(station: StationId): Side {
  return STATIONS[station].side;
}

function mirror([x, y, z]: Point, side: Side): Point {
  return [x, y, z * side];
}

export function axisAt(tiltDeg: number): Point {
  const angle = toRadians(tiltDeg);
  return [Math.cos(angle), Math.sin(angle), 0];
}

function podSpec(kind: PodKind): PodSpec {
  return kind === 'tip' ? TIP_POD : TAIL_POD;
}

export function hingeOf(station: StationId): Point {
  const { kind, side } = STATIONS[station];
  return mirror(kind === 'inboard' ? INBOARD_JOINT : podSpec(kind).hinge, side);
}

export function hubAt(station: StationId, tiltDeg: number): Point {
  const { kind } = STATIONS[station];
  const [hx, hy, hz] = hingeOf(station);
  if (kind === 'inboard') {
    const [dx, dy] = linkagePose(tiltDeg).hub;
    return [hx + dx, hy + dy, hz];
  }
  const [ax, ay] = axisAt(tiltDeg);
  const { arm } = podSpec(kind);
  return [hx + arm * ax, hy + arm * ay, hz];
}

function along([x, y, z]: Point, [ax, ay, az]: Point, distance: number): Point {
  return [x + ax * distance, y + ay * distance, z + az * distance];
}

export function podSegment(station: StationId, tiltDeg: number): Segment {
  const { kind } = STATIONS[station];
  const axis = axisAt(tiltDeg);
  const hub = hubAt(station, tiltDeg);
  if (kind === 'inboard') {
    return {
      from: along(hub, axis, -MOTOR_UNIT.behindHub),
      to: along(hub, axis, MOTOR_UNIT.noseAhead),
      radius: MOTOR_UNIT.radius,
    };
  }
  const spec = podSpec(kind);
  return {
    from: along(hingeOf(station), axis, -spec.tailBehind),
    to: along(hub, axis, spec.noseAhead),
    radius: spec.radius,
  };
}

export function nacelleSegment(side: Side): Segment {
  return {
    from: [INBOARD_NACELLE.back, INBOARD_NACELLE.axisY, side * INBOARD_NACELLE.z],
    to: [INBOARD_NACELLE.front, INBOARD_NACELLE.axisY, side * INBOARD_NACELLE.z],
    radius: INBOARD_NACELLE.noseRadius,
  };
}

export function insideNacelle([x, y, z]: Point, side: Side, margin: number): boolean {
  if (x < INBOARD_NACELLE.back - margin || x > INBOARD_NACELLE.front + margin) return false;
  const radial = Math.hypot(y - INBOARD_NACELLE.axisY, z - side * INBOARD_NACELLE.z);
  return radial <= INBOARD_NACELLE.noseRadius + margin;
}

export function fuselageSectionAt(x: number): FuselageStation | null {
  const first = FUSELAGE_STATIONS[0];
  const last = FUSELAGE_STATIONS[FUSELAGE_STATIONS.length - 1];
  if (x > first.x || x < last.x) return null;
  const index = FUSELAGE_STATIONS.findIndex((_, i) => x >= FUSELAGE_STATIONS[i + 1].x);
  const front = FUSELAGE_STATIONS[index];
  const back = FUSELAGE_STATIONS[index + 1];
  const share = (front.x - x) / (front.x - back.x);
  return {
    x,
    halfWidth: lerp(front.halfWidth, back.halfWidth, share),
    belly: lerp(front.belly, back.belly, share),
    roof: lerp(front.roof, back.roof, share),
  };
}

export interface WingSection {
  readonly leadingEdge: number;
  readonly trailingEdge: number;
  readonly y: number;
  readonly thickness: number;
}

export function wingChordY(absZ: number): number {
  const inner = Math.min(absZ, WING.breakZ);
  const outer = Math.max(absZ - WING.breakZ, 0);
  return (
    WING.rootY +
    inner * Math.tan(toRadians(WING.innerDihedralDeg)) +
    outer * Math.tan(toRadians(WING.outerDihedralDeg))
  );
}

export function wingSectionAt(absZ: number): WingSection | null {
  if (absZ > WING.tipZ) return null;
  const share = absZ / WING.tipZ;
  const leadingEdge = lerp(WING.rootLeadingEdge, WING.tipLeadingEdge, share);
  const chord = leadingEdge - WING.trailingEdge;
  return {
    leadingEdge,
    trailingEdge: WING.trailingEdge,
    y: wingChordY(absZ),
    thickness: chord * lerp(WING.rootThickness, WING.tipThickness, share),
  };
}

export interface TailSection {
  readonly leadingEdge: number;
  readonly trailingEdge: number;
  readonly y: number;
}

export function vTailSectionAt(absZ: number): TailSection | null {
  if (absZ < V_TAIL.rootZ || absZ > V_TAIL.tipZ) return null;
  const share = (absZ - V_TAIL.rootZ) / (V_TAIL.tipZ - V_TAIL.rootZ);
  return {
    leadingEdge: lerp(V_TAIL.rootLeadingEdge, V_TAIL.tipLeadingEdge, share),
    trailingEdge: lerp(V_TAIL.rootTrailingEdge, V_TAIL.tipTrailingEdge, share),
    y: V_TAIL.rootY + (absZ - V_TAIL.rootZ) * Math.tan(toRadians(V_TAIL.dihedralDeg)),
  };
}

export function segmentDistance(point: Point, { from, to }: Segment): number {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const v = [point[0] - from[0], point[1] - from[1], point[2] - from[2]];
  const lengthSq = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const t = clamp((v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / lengthSq, 0, 1);
  return Math.hypot(v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]);
}

export function insideFuselage([x, y, z]: Point, margin: number): boolean {
  const section = fuselageSectionAt(x);
  if (!section) return false;
  const halfHeight = (section.roof - section.belly) / 2 + margin;
  const centre = (section.roof + section.belly) / 2;
  const across = Math.abs(z) / (section.halfWidth + margin);
  const up = Math.abs(y - centre) / halfHeight;
  return across ** FUSELAGE_SECTION_EXPONENT + up ** FUSELAGE_SECTION_EXPONENT <= 1;
}

export function insideWing([x, y, z]: Point, margin: number): boolean {
  const section = wingSectionAt(Math.abs(z));
  if (!section) return false;
  const withinChord = x <= section.leadingEdge + margin && x >= section.trailingEdge - margin;
  return withinChord && Math.abs(y - section.y) <= section.thickness / 2 + margin;
}

export function insideVTail([x, y, z]: Point, margin: number): boolean {
  const dihedral = toRadians(V_TAIL.dihedralDeg);
  const absZ = Math.abs(z);
  const offPlane =
    (y - V_TAIL.rootY) * Math.cos(dihedral) - (absZ - V_TAIL.rootZ) * Math.sin(dihedral);
  const spanZ =
    V_TAIL.rootZ +
    ((y - V_TAIL.rootY) * Math.sin(dihedral) + (absZ - V_TAIL.rootZ) * Math.cos(dihedral)) *
      Math.cos(dihedral);
  const section = vTailSectionAt(clamp(spanZ, V_TAIL.rootZ, V_TAIL.tipZ));
  if (!section || spanZ > V_TAIL.tipZ + margin || spanZ < V_TAIL.rootZ - margin) return false;
  const withinChord = x <= section.leadingEdge + margin && x >= section.trailingEdge - margin;
  return withinChord && Math.abs(offPlane) <= V_TAIL.thickness / 2 + margin;
}

export function insideSegment(point: Point, segment: Segment, margin: number): boolean {
  return segmentDistance(point, segment) <= segment.radius + margin;
}

export interface DiscGeometry {
  readonly centre: Point;
  readonly axis: Point;
}

export function discAt(station: StationId, tiltDeg: number): DiscGeometry {
  return { centre: hubAt(station, tiltDeg), axis: axisAt(tiltDeg) };
}

export function distanceToDisc(point: Point, { centre, axis }: DiscGeometry): number {
  const v = [point[0] - centre[0], point[1] - centre[1], point[2] - centre[2]];
  const normal = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  const inPlane = Math.hypot(
    v[0] - normal * axis[0],
    v[1] - normal * axis[1],
    v[2] - normal * axis[2],
  );
  return Math.hypot(normal, Math.max(0, inPlane - PROPELLER_RADIUS_M));
}

export function discSamples(
  { centre, axis }: DiscGeometry,
  rings: number,
  spokes: number,
): Point[] {
  const across: Point = [-axis[1], axis[0], 0];
  const side: Point = [0, 0, 1];
  const points: Point[] = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    const radius = lerp(BLADE_ROOT_RADIUS_M, PROPELLER_RADIUS_M, ring / rings);
    for (let spoke = 0; spoke < spokes; spoke += 1) {
      const angle = (spoke / spokes) * Math.PI * 2;
      const a = Math.cos(angle) * radius;
      const b = Math.sin(angle) * radius;
      points.push([
        centre[0] + a * across[0] + b * side[0],
        centre[1] + a * across[1] + b * side[1],
        centre[2] + a * across[2] + b * side[2],
      ]);
    }
  }
  return points;
}

export function hoverHubs(): Readonly<Record<StationId, Point>> {
  return Object.fromEntries(STATION_IDS.map((id) => [id, hubAt(id, 90)])) as Record<
    StationId,
    Point
  >;
}
