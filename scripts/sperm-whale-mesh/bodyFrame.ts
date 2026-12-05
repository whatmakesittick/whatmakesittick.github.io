import type { GlbMesh } from './glb.ts';

const AXES = 3;
const WELD_DIGITS = 3;
const NOTCH_BAND_SHARE = 0.01;

export interface MeshFrames {
  readonly id: string;
  readonly indices: Uint32Array;
  readonly frames: readonly Float32Array[];
}

export interface Extent {
  readonly snoutX: number;
  readonly notchX: number;
  readonly lengthM: number;
}

function toBodyAxes(source: Float32Array, scale: number, out: Float32Array): Float32Array {
  for (let i = 0; i < source.length; i += AXES) {
    const [x, y, z] = [source[i], source[i + 1], source[i + 2]];
    out[i] = z * scale;
    out[i + 1] = y * scale;
    out[i + 2] = -x * scale;
  }
  return out;
}

function weldMap(positions: Float32Array): { map: Uint32Array; kept: number[] } {
  const seen = new Map<string, number>();
  const map = new Uint32Array(positions.length / AXES);
  const kept: number[] = [];
  for (let v = 0; v < map.length; v++) {
    const key = Array.from(positions.subarray(v * AXES, v * AXES + AXES), (value) =>
      value.toFixed(WELD_DIGITS),
    ).join(',');
    const found = seen.get(key);
    if (found === undefined) {
      seen.set(key, kept.length);
      map[v] = kept.length;
      kept.push(v);
    } else {
      map[v] = found;
    }
  }
  return { map, kept };
}

function pick(positions: Float32Array, kept: readonly number[]): Float32Array {
  const out = new Float32Array(kept.length * AXES);
  kept.forEach((source, v) =>
    out.set(positions.subarray(source * AXES, source * AXES + AXES), v * AXES),
  );
  return out;
}

function dropDegenerate(indices: Uint32Array): Uint32Array {
  const kept: number[] = [];
  for (let t = 0; t < indices.length; t += AXES) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    if (a !== b && b !== c && a !== c) kept.push(a, b, c);
  }
  return Uint32Array.from(kept);
}

export function meshFrames(id: string, mesh: GlbMesh, unitsPerMetre: number): MeshFrames {
  const scale = 1 / unitsPerMetre;
  const { map, kept } = weldMap(mesh.positions);
  const indices = dropDegenerate(mesh.indices.map((index) => map[index]));
  const rest = toBodyAxes(mesh.positions, scale, new Float32Array(mesh.positions.length));
  const shapes = [rest];
  for (const delta of mesh.targets) {
    const shape = new Float32Array(mesh.positions.length);
    for (let i = 0; i < shape.length; i++) shape[i] = mesh.positions[i] + delta[i];
    shapes.push(toBodyAxes(shape, scale, shape));
  }
  return { id, indices, frames: shapes.map((shape) => pick(shape, kept)) };
}

export function measureExtent(positions: Float32Array): Extent {
  let snoutX = -Infinity;
  let span = 0;
  for (let i = 0; i < positions.length; i += AXES) {
    snoutX = Math.max(snoutX, positions[i]);
    span = Math.max(span, Math.abs(positions[i + 2]));
  }
  let notchX = Infinity;
  for (let i = 0; i < positions.length; i += AXES) {
    if (Math.abs(positions[i + 2]) < span * NOTCH_BAND_SHARE)
      notchX = Math.min(notchX, positions[i]);
  }
  return { snoutX, notchX, lengthM: snoutX - notchX };
}

export function transformAll(
  meshes: readonly MeshFrames[],
  map: (positions: Float32Array) => void,
): void {
  meshes.forEach((mesh) => mesh.frames.forEach(map));
}

export function scaleAbout(
  positions: Float32Array,
  originX: number,
  originY: number,
  factor: number,
): void {
  for (let i = 0; i < positions.length; i += AXES) {
    positions[i] = originX + (positions[i] - originX) * factor;
    positions[i + 1] = originY + (positions[i + 1] - originY) * factor;
    positions[i + 2] *= factor;
  }
}
