import { BufferGeometry, Float32BufferAttribute, ShapeGeometry, Vector3 } from 'three';
import type { Shape } from 'three';

export type Point3 = readonly [number, number, number];

export const TOP = 1e4;
export const WATER = 2e4;
export const TOP_ATTRIBUTE = 'groundTop';

export interface Levels {
  readonly top: Float32Array;
  readonly water: Float32Array;
  readonly hollow: Float32Array;
}

export interface Lifted {
  readonly geometry: BufferGeometry;
  readonly slots: Int32Array;
  readonly columns: Int32Array;
}

const SHAPE_SEGMENTS = 20;
const ROLE_BITS = 2;
const ROLE_MASK = 3;
const ROLE = { top: 0, cut: 1, water: 2 } as const;
const ab = new Vector3();
const ac = new Vector3();
const facing = new Vector3();

export class Sheet {
  readonly points: number[] = [];

  triangle(normal: Point3, a: Point3, b: Point3, c: Point3): this {
    ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const flip = ab.cross(ac).dot(facing.set(...normal)) < 0;
    this.points.push(...a, ...(flip ? c : b), ...(flip ? b : c));
    return this;
  }

  quad(normal: Point3, a: Point3, b: Point3, c: Point3, d: Point3): this {
    return this.triangle(normal, a, b, c).triangle(normal, a, c, d);
  }

  shape(shape: Shape, z: number, side: number): this {
    const geometry = new ShapeGeometry(shape, SHAPE_SEGMENTS);
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    const corner = (i: number): Point3 => {
      const vertex = index ? index.getX(i) : i;
      return [position.getX(vertex), position.getY(vertex), z];
    };
    for (let i = 0; i < count; i += 3)
      this.triangle([0, 0, side], corner(i), corner(i + 1), corner(i + 2));
    geometry.dispose();
    return this;
  }
}

export function bindSheet(sheet: Sheet, samples: ReadonlyMap<number, number>): Lifted {
  const array = new Float32Array(sheet.points);
  const slots = new Int32Array(array.length / 3).fill(-1);
  const columns = new Int32Array(array.length / 3);
  slots.forEach((_, vertex) => {
    const y = array[vertex * 3 + 1];
    const sample = samples.get(array[vertex * 3 + 2]) ?? 0;
    columns[vertex] = sample;
    if (y < TOP) return;
    const role = y >= WATER ? ROLE.water : array[vertex * 3] === 0 ? ROLE.cut : ROLE.top;
    slots[vertex] = (sample << ROLE_BITS) | role;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(array, 3));
  geometry.setAttribute(TOP_ATTRIBUTE, new Float32BufferAttribute(columns.length, 1));
  return { geometry, slots, columns };
}

export function lift({ geometry, slots, columns }: Lifted, { top, water, hollow }: Levels): void {
  const position = geometry.getAttribute('position');
  const array = position.array as Float32Array;
  slots.forEach((slot, vertex) => {
    if (slot < 0) return;
    const sample = slot >> ROLE_BITS;
    const role = slot & ROLE_MASK;
    array[vertex * 3 + 1] =
      role === ROLE.water ? water[sample] : top[sample] - (role === ROLE.cut ? hollow[sample] : 0);
  });
  const ground = geometry.getAttribute(TOP_ATTRIBUTE);
  const levels = ground.array as Float32Array;
  columns.forEach((sample, vertex) => (levels[vertex] = top[sample]));
  position.needsUpdate = true;
  ground.needsUpdate = true;
  geometry.computeVertexNormals();
}
