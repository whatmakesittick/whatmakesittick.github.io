import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export type SurfacePoint = (u: number, v: number, out: Vector3) => void;

export interface SurfaceSpec {
  readonly rows: number;
  readonly cols: number;
  readonly closed: boolean;
  readonly point: SurfacePoint;
  uv(u: number, v: number): readonly [number, number];
  height?(u: number, v: number): number;
  shade?(u: number, v: number): readonly [number, number, number];
}

const point = new Vector3();
const alongRow = new Vector3();
const acrossRow = new Vector3();

function gridNormals(positions: Float32Array, { rows, cols, closed }: SurfaceSpec): Float32Array {
  const normals = new Float32Array(positions.length);
  const width = cols + 1;
  const load = (row: number, col: number, out: Vector3) =>
    out.fromArray(positions, (row * width + col) * 3);
  for (let row = 0; row <= rows; row += 1) {
    for (let col = 0; col <= cols; col += 1) {
      const before = col > 0 ? col - 1 : closed ? cols - 1 : 0;
      const after = col < cols ? col + 1 : closed ? 1 : cols;
      load(row, after, alongRow).sub(load(row, before, point));
      load(Math.min(row + 1, rows), col, acrossRow).sub(load(Math.max(row - 1, 0), col, point));
      alongRow.cross(acrossRow).normalize();
      alongRow.toArray(normals, (row * width + col) * 3);
    }
  }
  return normals;
}

function gridIndex({ rows, cols }: SurfaceSpec): number[] {
  const index: number[] = [];
  const width = cols + 1;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const a = row * width + col;
      index.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
    }
  }
  return index;
}

export function surfaceGeometry(spec: SurfaceSpec): BufferGeometry {
  const { rows, cols } = spec;
  const count = (rows + 1) * (cols + 1);
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3).fill(1);
  const each = (visit: (u: number, v: number, index: number) => void) => {
    for (let i = 0; i < count; i += 1)
      visit(Math.floor(i / (cols + 1)) / rows, (i % (cols + 1)) / cols, i);
  };
  each((u, v, i) => {
    spec.point(u, v, point);
    point.toArray(positions, i * 3);
    uvs.set(spec.uv(u, v), i * 2);
    if (spec.shade) colors.set(spec.shade(u, v), i * 3);
  });
  let normals = gridNormals(positions, spec);
  if (spec.height) {
    each((u, v, i) => {
      const lift = spec.height?.(u, v) ?? 0;
      for (let axis = 0; axis < 3; axis += 1)
        positions[i * 3 + axis] += normals[i * 3 + axis] * lift;
    });
    normals = gridNormals(positions, spec);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(gridIndex(spec));
  return geometry;
}
