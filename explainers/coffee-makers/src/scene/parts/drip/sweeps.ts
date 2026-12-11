import { Vector2 } from 'three';
import type { BufferGeometry, Curve, Vector3 } from 'three';
import { FULL_TURN, toRadians } from '@core/math';
import { MeshBuilder } from '../../geometry/meshBuilder';
import { halfSolid } from '../../geometry/revolve';
import type { Profile, ProfilePoint } from '../../geometry/revolve';

export interface SectionFrame {
  readonly point: Vector3;
  readonly out: Vector3;
  readonly along?: number;
}

const CREASE = Math.cos(toRadians(35));
const CAP_STEPS = 6;

export function tube(
  curve: Curve<Vector3>,
  radius: number,
  segments = 32,
  radial = 12,
): BufferGeometry {
  const builder = new MeshBuilder();
  const { normals, binormals } = curve.computeFrenetFrames(segments, false);
  const rows = normals.map((normal, row) => {
    const centre = curve.getPointAt(row / segments);
    return Array.from({ length: radial + 1 }, (_, index) => {
      const angle = (FULL_TURN * index) / radial;
      const facing = normal
        .clone()
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(binormals[row], Math.sin(angle));
      return builder.vertex(
        centre.clone().addScaledVector(facing, radius).toArray(),
        facing.toArray(),
      );
    });
  });
  rows.slice(1).forEach((upper, row) => {
    const lower = rows[row];
    for (let index = 0; index < radial; index += 1) {
      builder.quad(lower[index], lower[index + 1], upper[index + 1], upper[index]);
    }
  });
  return builder.build();
}

function segmentNormal(from: ProfilePoint, to: ProfilePoint): Vector2 {
  return new Vector2(to[1] - from[1], from[0] - to[0]).normalize();
}

function vertexNormals(profile: Profile, closed: boolean): [Vector2, Vector2][] {
  const count = closed ? profile.length : profile.length - 1;
  const own = Array.from({ length: count }, (_, index) =>
    segmentNormal(profile[index], profile[(index + 1) % profile.length]),
  );
  const blend = (a: Vector2 | undefined, b: Vector2) =>
    a && a.dot(b) >= CREASE ? a.clone().add(b).normalize() : b;
  return own.map((normal, index) => {
    const previous = closed || index > 0 ? own.at(index - 1) : undefined;
    const next = closed || index < count - 1 ? own[(index + 1) % count] : undefined;
    return [blend(previous, normal), blend(next, normal)];
  });
}

export function sweepSection(
  frames: readonly SectionFrame[],
  profile: Profile,
  closed = false,
): BufferGeometry {
  const builder = new MeshBuilder();
  const normals = vertexNormals(profile, closed);
  const place = (frame: SectionFrame, [u, y]: ProfilePoint, normal: Vector2) =>
    builder.vertex(
      [frame.point.x + frame.out.x * u, y, frame.point.z + frame.out.z * u],
      [frame.out.x * normal.x, normal.y, frame.out.z * normal.x],
      frame.along,
    );
  normals.forEach(([start, end], index) => {
    const from = profile[index];
    const to = profile[(index + 1) % profile.length];
    const rows = frames.map((frame) => [place(frame, from, start), place(frame, to, end)]);
    rows.slice(1).forEach(([a, b], row) => builder.quad(rows[row][0], rows[row][1], b, a));
  });
  return builder.build();
}

export function halfCapsule(radius: number, length: number): BufferGeometry {
  const half = length / 2 - radius;
  const cap = (sign: number) =>
    Array.from({ length: CAP_STEPS + 1 }, (_, step) => {
      const angle = (Math.PI / 2) * (step / CAP_STEPS);
      return [radius * Math.sin(angle), sign * (half + radius * Math.cos(angle))] as const;
    });
  const profile: Profile = [...cap(-1), ...cap(1).reverse()];
  return halfSolid(profile, { sides: 12 });
}
