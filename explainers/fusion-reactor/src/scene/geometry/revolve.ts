import { BufferGeometry, Float32BufferAttribute } from 'three';
import { arcLengths, normals } from './profile';
import type { Point } from './profile';

export interface Sweep {
  readonly from: number;
  readonly to: number;
  readonly segments: number;
  readonly skip?: (phi: number, z: number, r: number) => boolean;
}

export function surface(
  positions: number[],
  sides: number[],
  uvs: number[],
  indices: number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(sides, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function revolve(profile: readonly Point[], sweep: Sweep): BufferGeometry {
  const positions: number[] = [];
  const sides: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const lengths = arcLengths(profile);
  const faces = normals(profile);
  const step = (sweep.to - sweep.from) / sweep.segments;
  for (let column = 0; column <= sweep.segments; column += 1) {
    const phi = sweep.from + column * step;
    profile.forEach(([r, z], row) => {
      const [nr, nz] = faces[row] ?? [1, 0];
      positions.push(r * Math.sin(phi), z, r * Math.cos(phi));
      sides.push(nr * Math.sin(phi), nz, nr * Math.cos(phi));
      uvs.push(phi, lengths[row] ?? 0);
    });
  }
  const rows = profile.length;
  for (let column = 0; column < sweep.segments; column += 1) {
    for (let row = 0; row < rows - 1; row += 1) {
      const [r = 0, z = 0] = profile[row] ?? [];
      const [r2 = 0, z2 = 0] = profile[row + 1] ?? [];
      const phi = sweep.from + (column + 0.5) * step;
      if (sweep.skip?.(phi, (z + z2) / 2, (r + r2) / 2)) continue;
      const a = column * rows + row;
      const b = a + rows;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return surface(positions, sides, uvs, indices);
}

export type Quad = readonly [Point, Point, Point, Point];

function signedArea(quad: Quad): number {
  return quad.reduce((sum, a, index) => {
    const b = quad[(index + 1) % quad.length] ?? a;
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0);
}

export function cutFaces(quads: readonly Quad[], proud = 0): BufferGeometry {
  const positions: number[] = [];
  const sides: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const end of [1, -1]) {
    for (const quad of quads) {
      const first = positions.length / 3;
      for (const [r, z] of quad) {
        positions.push(-proud, z, r * end);
        sides.push(-1, 0, 0);
        uvs.push(r, z);
      }
      const [b, c, d] = [first + 1, first + 2, first + 3];
      if (signedArea(quad) * end > 0) indices.push(first, b, c, first, c, d);
      else indices.push(first, c, b, first, d, c);
    }
  }
  return surface(positions, sides, uvs, indices);
}

export function stripQuads(left: readonly Point[], right: readonly Point[]): Quad[] {
  return left.slice(1).map((point, index) => {
    const start = left[index] ?? point;
    return [start, right[index] ?? start, right[index + 1] ?? point, point];
  });
}

export type Corner = readonly [x: number, y: number, z: number];

export function sweepLoops(loops: readonly (readonly Corner[])[], closed: boolean): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const width = loops[0]?.length ?? 0;
  for (let edge = 0; edge < width; edge += 1) {
    const first = positions.length / 3;
    let along = 0;
    loops.forEach((loop, index) => {
      const a = loop[edge] ?? [0, 0, 0];
      const b = loop[(edge + 1) % width] ?? a;
      const before = loops[index - 1]?.[edge] ?? a;
      along += Math.hypot(a[0] - before[0], a[1] - before[1]);
      positions.push(...a, ...b);
      uvs.push(a[2] / a[0], along, b[2] / b[0], along);
    });
    const rows = closed ? loops.length : loops.length - 1;
    for (let row = 0; row < rows; row += 1) {
      const a = first + row * 2;
      const next = first + ((row + 1) % loops.length) * 2;
      indices.push(a, next, a + 1, a + 1, next, next + 1);
    }
  }
  const geometry = surface(positions, positions.slice(), uvs, indices);
  geometry.computeVertexNormals();
  return geometry;
}
