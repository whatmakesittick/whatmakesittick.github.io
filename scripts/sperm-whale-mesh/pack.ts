import { writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';
import { format, resolveConfig } from 'prettier';

const AXES = 3;
const VARINT_MORE = 0x80;
const VARINT_MASK = 0x7f;
const VARINT_BITS = 7;

export type PackedKind = 'u8' | 'u16';

export class Blob {
  private readonly chunks: Uint8Array[] = [];
  private size = 0;
  readonly arrays: Record<string, [PackedKind, number, number]> = {};

  add(name: string, kind: PackedKind, values: Uint8Array | Uint16Array): void {
    const width = kind === 'u16' ? 2 : 1;
    const padding = (width - (this.size % width)) % width;
    if (padding) this.push(new Uint8Array(padding));
    this.arrays[name] = [kind, this.size, values.length];
    this.push(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));
  }

  base64(): string {
    return Buffer.concat(this.chunks).toString('base64');
  }

  private push(bytes: Uint8Array): void {
    this.chunks.push(Uint8Array.from(bytes));
    this.size += bytes.length;
  }
}

function pushVarint(out: number[], value: number): void {
  let rest = value;
  while (rest >= VARINT_MORE) {
    out.push((rest & VARINT_MASK) | VARINT_MORE);
    rest = Math.floor(rest / (1 << VARINT_BITS));
  }
  out.push(rest);
}

function zigzag(value: number): number {
  return value >= 0 ? value * 2 : -value * 2 - 1;
}

export function encodePositions(positions: Float32Array, step: number): Uint8Array {
  const out: number[] = [];
  const count = positions.length / AXES;
  for (let axis = 0; axis < AXES; axis++) {
    let previous = 0;
    for (let v = 0; v < count; v++) {
      const value = Math.round(positions[v * AXES + axis] / step);
      pushVarint(out, zigzag(value - previous));
      previous = value;
    }
  }
  return Uint8Array.from(out);
}

export function decodePositionsForCheck(
  bytes: Uint8Array,
  count: number,
  step: number,
): Float32Array {
  const out = new Float32Array(count * AXES);
  let cursor = 0;
  const next = (): number => {
    let value = 0;
    let factor = 1;
    while (bytes[cursor] >= VARINT_MORE) {
      value += (bytes[cursor++] & VARINT_MASK) * factor;
      factor *= 1 << VARINT_BITS;
    }
    value += bytes[cursor++] * factor;
    return value % 2 === 0 ? value / 2 : -(value + 1) / 2;
  };
  for (let axis = 0; axis < AXES; axis++) {
    let value = 0;
    for (let v = 0; v < count; v++) {
      value += next();
      out[v * AXES + axis] = value * step;
    }
  }
  return out;
}

export function encodeTriangles(indices: Uint32Array): Uint8Array {
  const out: number[] = [];
  const count = indices.length / AXES;
  let previous = 0;
  for (let t = 0; t < count; t++) {
    pushVarint(out, zigzag(indices[t * AXES] - previous));
    previous = indices[t * AXES];
  }
  for (let corner = 1; corner < AXES; corner++) {
    for (let t = 0; t < count; t++) {
      pushVarint(out, zigzag(indices[t * AXES + corner] - indices[t * AXES]));
    }
  }
  return Uint8Array.from(out);
}

const INDEX_BYTES = 4;

export async function encodeTrianglesMeshopt(indices: Uint32Array): Promise<Uint8Array> {
  await MeshoptEncoder.ready;
  const bytes = new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength);
  return MeshoptEncoder.encodeIndexBuffer(bytes, indices.length, INDEX_BYTES);
}

export async function writeModule(
  path: string,
  typeImport: string,
  typeName: string,
  exportName: string,
  meta: object,
  blob: Blob,
): Promise<void> {
  const body = JSON.stringify({ ...meta, arrays: blob.arrays, bytes: blob.base64() });
  const text = `import type { ${typeName} } from '${typeImport}';\n\nexport const ${exportName}: ${typeName} = ${body};\n`;
  const options = (await resolveConfig(path)) ?? {};
  writeFileSync(path, await format(text, { ...options, filepath: path }));
}
