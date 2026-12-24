import { Float32BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import type { ScenePoint } from '../../../model/frame';

const BEND_STEPS = 6;
const REACH_LIMIT = 0.48;
const SAME_PLACE = 1e-4;
const STEEP = 0.95;

const vector = ([x, y, z]: ScenePoint): Vector3 => new Vector3(x, y, z);

export function routeLength(points: readonly Vector3[]): number {
  return points.slice(1).reduce((sum, point, i) => sum + point.distanceTo(points[i]), 0);
}

export function roundedRoute(corners: readonly ScenePoint[], bend: number): Vector3[] {
  const stops = corners.map(vector);
  const route = [stops[0]];
  const push = (point: Vector3): void => {
    if (route[route.length - 1].distanceTo(point) > SAME_PLACE) route.push(point);
  };
  for (let i = 1; i < stops.length - 1; i += 1) {
    const corner = stops[i];
    const before = stops[i - 1].clone().sub(corner);
    const after = stops[i + 1].clone().sub(corner);
    const reach = Math.min(bend, before.length() * REACH_LIMIT, after.length() * REACH_LIMIT);
    const enter = corner.clone().addScaledVector(before.normalize(), reach);
    const leave = corner.clone().addScaledVector(after.normalize(), reach);
    for (let step = 0; step <= BEND_STEPS; step += 1) {
      const t = step / BEND_STEPS;
      push(
        enter
          .clone()
          .multiplyScalar((1 - t) ** 2)
          .addScaledVector(corner, 2 * t * (1 - t))
          .addScaledVector(leave, t * t),
      );
    }
  }
  push(stops[stops.length - 1]);
  return route;
}

export interface Ring {
  readonly centre: Vector3;
  readonly along: number;
  readonly spokes: readonly Vector3[];
}

export function ringsAlong(route: readonly Vector3[], sides: number): Ring[] {
  let along = 0;
  let across = new Vector3();
  return route.map((centre, i) => {
    const from = route[Math.max(i - 1, 0)];
    const to = route[Math.min(i + 1, route.length - 1)];
    const forward = to.clone().sub(from).normalize();
    if (i === 0) across = Math.abs(forward.y) > STEEP ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    else along += centre.distanceTo(route[i - 1]);
    across = across.clone().addScaledVector(forward, -across.dot(forward)).normalize();
    const side = new Vector3().crossVectors(forward, across);
    const spokes = Array.from({ length: sides + 1 }, (_, k) => {
      const angle = (k / sides) * FULL_TURN;
      return across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
    });
    return { centre, along, spokes };
  });
}

export function ringIndex(rings: number, sides: number, first = 0): number[] {
  const index: number[] = [];
  for (let ring = 0; ring < rings - 1; ring += 1)
    for (let side = 0; side < sides; side += 1) {
      const a = first + ring * (sides + 1) + side;
      const b = a + sides + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return index;
}

export function pipeGeometry(
  route: readonly Vector3[],
  radius: number | ((along: number) => number),
  sides = 10,
): BufferGeometry {
  const wide = typeof radius === 'number' ? () => radius : radius;
  const rings = ringsAlong(route, sides);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  rings.forEach(({ centre, along, spokes }) =>
    spokes.forEach((spoke, k) => {
      const point = centre.clone().addScaledVector(spoke, wide(along));
      position.push(point.x, point.y, point.z);
      normal.push(spoke.x, spoke.y, spoke.z);
      uv.push(k / sides, along);
    }),
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(ringIndex(rings.length, sides));
  return geometry;
}
