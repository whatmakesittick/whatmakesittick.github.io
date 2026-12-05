import { readFileSync } from 'node:fs';

const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;
const TRIANGLES = 4;

const COMPONENTS: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

interface Accessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  sparse?: unknown;
}

interface BufferView {
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface Primitive {
  attributes: Record<string, number>;
  indices?: number;
  mode?: number;
  targets?: Record<string, number>[];
}

interface GltfJson {
  accessors: Accessor[];
  bufferViews: BufferView[];
  meshes: { name?: string; primitives: Primitive[] }[];
  nodes: { name?: string; mesh?: number }[];
  animations?: {
    channels: { sampler: number; target: { node: number; path: string } }[];
    samplers: { input: number; output: number }[];
  }[];
}

export interface GlbMesh {
  readonly name: string;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly targets: readonly Float32Array[];
}

export interface Glb {
  mesh(name: string): GlbMesh;
  morphFrames(name: string): readonly (readonly number[])[];
}

function chunks(file: Buffer): { json: GltfJson; bin: Buffer } {
  if (file.readUInt32LE(0) !== GLB_MAGIC || file.readUInt32LE(4) !== GLB_VERSION) {
    throw new Error('not a glTF 2.0 binary file');
  }
  const total = Math.min(file.readUInt32LE(8), file.length);
  let json: GltfJson | undefined;
  let bin: Buffer | undefined;
  for (let offset = HEADER_BYTES; offset + CHUNK_HEADER_BYTES <= total;) {
    const length = file.readUInt32LE(offset);
    const type = file.readUInt32LE(offset + 4);
    const start = offset + CHUNK_HEADER_BYTES;
    if (start + length > total) throw new Error('chunk runs past the end of the file');
    const data = file.subarray(start, start + length);
    if (type === JSON_CHUNK) json = JSON.parse(data.toString('utf8')) as GltfJson;
    if (type === BIN_CHUNK) bin = data;
    offset = start + length;
  }
  if (!json || !bin) throw new Error('missing JSON or binary chunk');
  return { json, bin };
}

function readComponent(bin: Buffer, componentType: number, at: number): number {
  if (componentType === FLOAT) return bin.readFloatLE(at);
  if (componentType === UNSIGNED_SHORT) return bin.readUInt16LE(at);
  if (componentType === UNSIGNED_INT) return bin.readUInt32LE(at);
  throw new Error(`unsupported component type ${componentType}`);
}

function componentBytes(componentType: number): number {
  return componentType === UNSIGNED_SHORT ? 2 : 4;
}

function readAccessor(json: GltfJson, bin: Buffer, index: number): number[] {
  const accessor = json.accessors[index];
  if (!accessor || accessor.bufferView === undefined || accessor.sparse) {
    throw new Error(`accessor ${index} is missing or sparse`);
  }
  const view = json.bufferViews[accessor.bufferView];
  const components = COMPONENTS[accessor.type];
  const size = componentBytes(accessor.componentType);
  const stride = view.byteStride ?? components * size;
  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const last = base + (accessor.count - 1) * stride + components * size;
  if (last > bin.length) throw new Error(`accessor ${index} runs past the binary chunk`);
  const values = new Array<number>(accessor.count * components);
  for (let item = 0; item < accessor.count; item++) {
    for (let c = 0; c < components; c++) {
      values[item * components + c] = readComponent(
        bin,
        accessor.componentType,
        base + item * stride + c * size,
      );
    }
  }
  return values;
}

export function readGlb(path: string): Glb {
  const { json, bin } = chunks(readFileSync(path));
  const meshIndex = (name: string): number => {
    const index = json.meshes.findIndex((mesh) => mesh.name === name);
    if (index < 0) throw new Error(`no mesh named ${name}`);
    return index;
  };
  return {
    mesh(name) {
      const primitive = json.meshes[meshIndex(name)].primitives[0];
      if ((primitive.mode ?? TRIANGLES) !== TRIANGLES || primitive.indices === undefined) {
        throw new Error(`${name} is not an indexed triangle mesh`);
      }
      return {
        name,
        positions: Float32Array.from(readAccessor(json, bin, primitive.attributes.POSITION)),
        indices: Uint32Array.from(readAccessor(json, bin, primitive.indices)),
        targets: (primitive.targets ?? []).map((target) =>
          Float32Array.from(readAccessor(json, bin, target.POSITION)),
        ),
      };
    },
    morphFrames(name) {
      const node = json.nodes.findIndex((item) => item.mesh === meshIndex(name));
      const animation = json.animations?.[0];
      const channel = animation?.channels.find(
        (item) => item.target.node === node && item.target.path === 'weights',
      );
      if (!animation || !channel) return [];
      const sampler = animation.samplers[channel.sampler];
      const frames = json.accessors[sampler.input].count;
      const weights = readAccessor(json, bin, sampler.output);
      const width = weights.length / frames;
      return Array.from({ length: frames }, (_, frame) =>
        weights.slice(frame * width, (frame + 1) * width),
      );
    },
  };
}
