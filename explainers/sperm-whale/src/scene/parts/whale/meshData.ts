import { base64Bytes, varintReader } from '@core/figure/bytes';
import { computeNormals } from '@core/figure/normals';

export type PackedKind = 'u8' | 'u16';

export interface WhaleMeshSummary {
  readonly id: string;
  readonly vertexCount: number;
  readonly triangleCount: number;
}

export interface WhaleMeshData {
  readonly lengthM: number;
  readonly headShare: number;
  readonly positionStep: number;
  readonly coordOne: number;
  readonly weightOne: number;
  readonly jointShares: readonly number[];
  readonly joints: readonly (readonly number[])[];
  readonly meshes: readonly WhaleMeshSummary[];
  readonly arrays: Readonly<Record<string, readonly (PackedKind | number)[]>>;
  readonly bytes: string;
}

export interface BodyGeometry {
  readonly vertexCount: number;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
  readonly coordinates: Float32Array;
  readonly bones: Uint8Array;
  readonly weights: Float32Array;
  readonly regions: Uint8Array;
}

export interface WhaleMeshSet {
  readonly lengthM: number;
  readonly headShare: number;
  readonly jointShares: readonly number[];
  readonly joints: Float32Array;
  readonly parts: Readonly<Record<string, BodyGeometry>>;
}

const AXES = 3;
const COORDS = 2;
const FULL_TURN = Math.PI * 2;

class PackedArrays {
  private readonly data: WhaleMeshData;
  private readonly bytes: Uint8Array<ArrayBuffer>;

  constructor(data: WhaleMeshData) {
    this.data = data;
    this.bytes = base64Bytes(data.bytes);
  }

  u8(name: string): Uint8Array {
    const [offset, count] = this.entry(name, 'u8');
    return new Uint8Array(this.bytes.buffer, offset, count);
  }

  u16(name: string): Uint16Array {
    const [offset, count] = this.entry(name, 'u16');
    return new Uint16Array(this.bytes.buffer, offset, count);
  }

  private entry(name: string, kind: PackedKind): [number, number] {
    const entry = this.data.arrays[name];
    if (!entry || entry[0] !== kind) throw new Error(`Missing ${kind} array ${name}`);
    return [Number(entry[1]), Number(entry[2])];
  }
}

function decodePositions(bytes: Uint8Array, count: number, step: number): Float32Array {
  const reader = varintReader(bytes);
  const out = new Float32Array(count * AXES);
  for (let axis = 0; axis < AXES; axis++) {
    let value = 0;
    for (let v = 0; v < count; v++) {
      value += reader.signed();
      out[v * AXES + axis] = value * step;
    }
  }
  return out;
}

function decodeTriangles(bytes: Uint8Array, count: number): Uint16Array {
  const reader = varintReader(bytes);
  const out = new Uint16Array(count * AXES);
  let corner = 0;
  for (let t = 0; t < count; t++) out[t * AXES] = corner += reader.signed();
  for (let axis = 1; axis < AXES; axis++) {
    for (let t = 0; t < count; t++) out[t * AXES + axis] = out[t * AXES] + reader.signed();
  }
  return out;
}

function decodeCoordinates(packed: Uint16Array, one: number): Float32Array {
  const out = new Float32Array(packed.length);
  for (let v = 0; v < packed.length; v += COORDS) {
    out[v] = packed[v] / one;
    out[v + 1] = (packed[v + 1] / one) * FULL_TURN - Math.PI;
  }
  return out;
}

function decodePart(
  data: WhaleMeshData,
  arrays: PackedArrays,
  summary: WhaleMeshSummary,
): BodyGeometry {
  const name = (field: string) => `${summary.id}.${field}`;
  const positions = decodePositions(
    arrays.u8(name('positions')),
    summary.vertexCount,
    data.positionStep,
  );
  const indices = decodeTriangles(arrays.u8(name('triangles')), summary.triangleCount);
  const normals = new Float32Array(positions.length);
  computeNormals(positions, indices, normals);
  const weights = Float32Array.from(arrays.u8(name('weights')), (value) => value / data.weightOne);
  return {
    vertexCount: summary.vertexCount,
    positions,
    normals,
    indices,
    coordinates: decodeCoordinates(arrays.u16(name('coordinates')), data.coordOne),
    bones: arrays.u8(name('bones')).slice(),
    weights,
    regions: arrays.u8(name('regions')).slice(),
  };
}

export function decodeWhaleMesh(data: WhaleMeshData): WhaleMeshSet {
  const arrays = new PackedArrays(data);
  return {
    lengthM: data.lengthM,
    headShare: data.headShare,
    jointShares: data.jointShares,
    joints: Float32Array.from(data.joints.flat()),
    parts: Object.fromEntries(
      data.meshes.map((summary) => [summary.id, decodePart(data, arrays, summary)]),
    ),
  };
}
