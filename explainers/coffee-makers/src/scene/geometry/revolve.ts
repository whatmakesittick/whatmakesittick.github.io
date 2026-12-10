import { ShapeUtils, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN, toRadians } from '@core/math';
import { MeshBuilder } from './meshBuilder';

export type ProfilePoint = readonly [r: number, y: number];
export type Profile = readonly ProfilePoint[];
export type Arc = 'full' | 'back' | readonly [start: number, end: number];

export interface RevolveOptions {
  readonly sides: number;
  readonly arc?: Arc;
  readonly facets?: boolean;
  readonly closed?: boolean;
  readonly creaseDeg?: number;
}

interface Segment {
  readonly from: ProfilePoint;
  readonly to: ProfilePoint;
  readonly startNormal: Vector2;
  readonly endNormal: Vector2;
}

interface Span {
  readonly start: number;
  readonly end: number;
  readonly centre: number;
}

const HALF_TURN = FULL_TURN / 2;
const DEFAULT_CREASE_DEG = 35;
const NAMED_ARCS = {
  full: [0, FULL_TURN],
  back: [HALF_TURN, FULL_TURN],
} as const;

export function arcRange(arc: Arc): readonly [number, number] {
  return typeof arc === 'string' ? NAMED_ARCS[arc] : arc;
}
const EPSILON = 1e-9;

function segmentNormal(from: ProfilePoint, to: ProfilePoint): Vector2 {
  return new Vector2(to[1] - from[1], -(to[0] - from[0])).normalize();
}

function profileSegments(profile: Profile, closed: boolean, creaseDeg: number): Segment[] {
  const count = closed ? profile.length : profile.length - 1;
  const pairs = Array.from({ length: count }, (_, index) => ({
    from: profile[index],
    to: profile[(index + 1) % profile.length],
  })).filter(({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1]) > EPSILON);
  const normals = pairs.map(({ from, to }) => segmentNormal(from, to));
  const crease = Math.cos(toRadians(creaseDeg));
  const blend = (a: Vector2, b: Vector2) =>
    a.dot(b) >= crease ? a.clone().add(b).normalize() : null;
  return pairs.map((pair, index) => {
    const own = normals[index];
    const previous = closed || index > 0 ? normals.at(index - 1) : undefined;
    const next =
      closed || index < pairs.length - 1 ? normals[(index + 1) % pairs.length] : undefined;
    return {
      ...pair,
      startNormal: (previous && blend(previous, own)) || own,
      endNormal: (next && blend(own, next)) || own,
    };
  });
}

function facetSpans(arc: Arc, sides: number): Span[] {
  const [first, last] = arcRange(arc);
  const step = FULL_TURN / sides;
  const breaks = [first];
  for (let index = 0; index <= sides * 2; index += 1) {
    const angle = (index + 0.5) * step;
    if (angle > first + EPSILON && angle < last - EPSILON) breaks.push(angle);
  }
  breaks.push(last);
  return breaks.slice(1).map((end, index) => {
    const start = breaks[index];
    return { start, end, centre: Math.round((start + end) / 2 / step) * step };
  });
}

function smoothAngles(arc: Arc, sides: number): number[] {
  const [first, last] = arcRange(arc);
  const count = Math.max(1, Math.ceil((sides * (last - first)) / FULL_TURN));
  return Array.from({ length: count + 1 }, (_, index) => first + ((last - first) * index) / count);
}

function addSmoothSegment(builder: MeshBuilder, segment: Segment, angles: number[]): void {
  const row = (point: ProfilePoint, normal: Vector2) =>
    angles.map((angle) => {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return builder.vertex(
        [point[0] * cos, point[1], point[0] * sin],
        [normal.x * cos, normal.y, normal.x * sin],
      );
    });
  const lower = row(segment.from, segment.startNormal);
  const upper = row(segment.to, segment.endNormal);
  for (let index = 0; index < angles.length - 1; index += 1) {
    builder.quad(lower[index], lower[index + 1], upper[index + 1], upper[index]);
  }
}

function addFacetSegment(builder: MeshBuilder, segment: Segment, spans: Span[]): void {
  const normal = segmentNormal(segment.from, segment.to);
  spans.forEach(({ start, end, centre }) => {
    const facing: [number, number, number] = [
      normal.x * Math.cos(centre),
      normal.y,
      normal.x * Math.sin(centre),
    ];
    const corner = (point: ProfilePoint, angle: number) => {
      const radius = point[0] / Math.cos(angle - centre);
      return builder.vertex([radius * Math.cos(angle), point[1], radius * Math.sin(angle)], facing);
    };
    builder.quad(
      corner(segment.from, start),
      corner(segment.from, end),
      corner(segment.to, end),
      corner(segment.to, start),
    );
  });
}

function addRevolution(builder: MeshBuilder, profile: Profile, options: RevolveOptions): void {
  const arc = options.arc ?? 'full';
  const segments = profileSegments(
    profile,
    options.closed ?? false,
    options.creaseDeg ?? DEFAULT_CREASE_DEG,
  );
  if (options.facets) {
    const spans = facetSpans(arc, options.sides);
    segments.forEach((segment) => addFacetSegment(builder, segment, spans));
    return;
  }
  const angles = smoothAngles(arc, options.sides);
  segments.forEach((segment) => addSmoothSegment(builder, segment, angles));
}

export function revolve(profile: Profile, options: RevolveOptions): BufferGeometry {
  const builder = new MeshBuilder();
  addRevolution(builder, profile, options);
  return builder.build();
}

export function addSectionFace(builder: MeshBuilder, outline: readonly Vector2[], z = 0): void {
  const triangles = ShapeUtils.triangulateShape([...outline], []);
  const first = builder.vertexCount;
  outline.forEach((point) => builder.vertex([point.x, point.y, z], [0, 0, 1]));
  triangles.forEach(([a, b, c]) => builder.triangle(first + a, first + b, first + c));
}

export function mirroredOutline(profile: Profile): Vector2[] {
  const right = profile.map(([r, y]) => new Vector2(r, y));
  const left = [...profile].reverse().map(([r, y]) => new Vector2(-r, y));
  return [...right, ...left].filter(
    (point, index, all) => index === 0 || point.distanceTo(all[index - 1]) > EPSILON,
  );
}

export function halfSolid(
  profile: Profile,
  options: Omit<RevolveOptions, 'arc' | 'closed'>,
): BufferGeometry {
  const builder = new MeshBuilder();
  addRevolution(builder, profile, { ...options, arc: 'back' });
  addSectionFace(builder, mirroredOutline(profile.filter(([r]) => r > EPSILON)));
  return builder.build();
}

export function polygonArea(apothem: number, sides: number): number {
  return sides * apothem * apothem * Math.tan(Math.PI / sides);
}

export function halfRing(
  loop: Profile,
  options: Omit<RevolveOptions, 'arc' | 'closed'>,
): BufferGeometry {
  const builder = new MeshBuilder();
  addRevolution(builder, loop, { ...options, arc: 'back', closed: true });
  addSectionFace(
    builder,
    loop.map(([r, y]) => new Vector2(r, y)),
  );
  addSectionFace(
    builder,
    loop.map(([r, y]) => new Vector2(-r, y)),
  );
  return builder.build();
}
