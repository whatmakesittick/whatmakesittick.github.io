import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Euler,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  Quaternion,
  TubeGeometry,
  Vector3,
} from 'three';
import type { ScenePoint } from '../../model/frame';
import { bundleGeometry } from './bundle';
import { lathe, metreBox, softBox, unitCylinder } from './shapes';
import type { Profile } from './shapes';

export interface Look {
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly heat?: number;
}

export interface PieceOptions {
  readonly matrix?: Matrix4;
  readonly uv?: readonly [number, number];
  readonly uvOffset?: readonly [number, number];
  readonly shade?: number;
}

export interface BoxOptions extends PieceOptions {
  readonly turn?: ScenePoint;
  readonly soft?: number;
}

export interface TubeOptions extends PieceOptions {
  readonly sides?: number;
  readonly endRadius?: number;
  readonly capped?: boolean;
}

const UP = new Vector3(0, 1, 0);
const STRUT_SIDES = 5;
const CABLE_SIDES = 4;
const BUNDLE_STEPS = 5;
const CABLE_STEP = 0.35;
const WIDE_INDEX = 65_535;

interface Store {
  readonly position: number[];
  readonly normal: number[];
  readonly uv: number[];
  readonly color: number[];
  readonly surface: number[];
  readonly index: number[];
}

function emptyStore(): Store {
  return { position: [], normal: [], uv: [], color: [], surface: [], index: [] };
}

function vector([x, y, z]: ScenePoint): Vector3 {
  return new Vector3(x, y, z);
}

function alongMatrix(from: ScenePoint, to: ScenePoint, radius = 1, length?: number): Matrix4 {
  const start = vector(from);
  const direction = vector(to).sub(start);
  const reach = length ?? direction.length();
  const turn = new Quaternion().setFromUnitVectors(UP, direction.normalize());
  return new Matrix4().compose(start, turn, new Vector3(radius, reach, radius));
}

export function pose(position: ScenePoint, turn: ScenePoint = [0, 0, 0]): Matrix4 {
  return new Matrix4().compose(
    vector(position),
    new Quaternion().setFromEuler(new Euler(...turn)),
    new Vector3(1, 1, 1),
  );
}

export class Bin {
  private readonly store: Store;
  private readonly base: Matrix4 | null;

  constructor(store: Store = emptyStore(), base: Matrix4 | null = null) {
    this.store = store;
    this.base = base;
  }

  get vertexCount(): number {
    return this.store.position.length / 3;
  }

  at(matrix: Matrix4): Bin {
    return new Bin(this.store, this.base ? this.base.clone().multiply(matrix) : matrix);
  }

  add(geometry: BufferGeometry, look: Look, options: PieceOptions = {}): this {
    const { store } = this;
    const { uv: [du, dv] = [1, 1], uvOffset: [ou, ov] = [0, 0], shade = 1 } = options;
    const matrix = new Matrix4();
    if (this.base) matrix.copy(this.base);
    if (options.matrix) matrix.multiply(options.matrix);
    const normals = new Matrix3().getNormalMatrix(matrix);
    const color = new Color(look.color).multiplyScalar(shade);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const start = this.vertexCount;
    const point = new Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      store.position.push(point.x, point.y, point.z);
      point.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize();
      store.normal.push(point.x, point.y, point.z);
      store.uv.push(uv.getX(i) * du + ou, uv.getY(i) * dv + ov);
      store.color.push(color.r, color.g, color.b);
      store.surface.push(look.roughness, look.metalness, look.heat ?? 0);
    }
    const index = geometry.getIndex();
    if (index) for (let i = 0; i < index.count; i += 1) store.index.push(start + index.getX(i));
    else for (let i = 0; i < position.count; i += 1) store.index.push(start + i);
    return this;
  }

  box(look: Look, centre: ScenePoint, size: ScenePoint, options: BoxOptions = {}): this {
    const extent = vector(size);
    const geometry = options.soft ? softBox(extent, options.soft) : metreBox(extent);
    const placed = pose(centre, options.turn);
    if (options.matrix) placed.premultiply(options.matrix);
    this.add(geometry, look, { ...options, matrix: placed });
    geometry.dispose();
    return this;
  }

  bundle(
    look: Look,
    centre: ScenePoint,
    size: ScenePoint,
    seed: number,
    options: BoxOptions & { readonly steps?: number } = {},
  ): this {
    const geometry = bundleGeometry(vector(size), seed, options.steps ?? BUNDLE_STEPS);
    const placed = pose(centre, options.turn);
    if (options.matrix) placed.premultiply(options.matrix);
    this.add(geometry, look, { ...options, matrix: placed });
    geometry.dispose();
    return this;
  }

  strut(
    look: Look,
    from: ScenePoint,
    to: ScenePoint,
    radius: number,
    options: TubeOptions = {},
  ): this {
    const taper = (options.endRadius ?? radius) / radius;
    const geometry = unitCylinder(options.sides ?? STRUT_SIDES, options.capped ?? false, taper);
    return this.add(geometry, look, { ...options, matrix: alongMatrix(from, to, radius) });
  }

  revolve(
    look: Look,
    from: ScenePoint,
    to: ScenePoint,
    profile: Profile,
    segments: number,
    options: PieceOptions & { readonly start?: number; readonly arc?: number } = {},
  ): this {
    const geometry = lathe(profile, segments, options.start, options.arc);
    this.add(geometry, look, { ...options, matrix: alongMatrix(from, to, 1, 1) });
    geometry.dispose();
    return this;
  }

  cable(look: Look, points: readonly ScenePoint[], radius: number, sides = CABLE_SIDES): this {
    const curve = new CatmullRomCurve3(points.map(vector));
    const steps = Math.max(points.length * 2, Math.round(curve.getLength() / CABLE_STEP));
    const geometry = new TubeGeometry(curve, steps, radius, sides);
    this.add(geometry, look);
    geometry.dispose();
    return this;
  }

  build(): BufferGeometry {
    const { position, normal, uv, color, surface, index } = this.store;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
    geometry.setAttribute('surface', new Float32BufferAttribute(surface, 3));
    const Wide = this.vertexCount > WIDE_INDEX ? Uint32Array : Uint16Array;
    geometry.setIndex(new BufferAttribute(new Wide(index), 1));
    return geometry;
  }
}
