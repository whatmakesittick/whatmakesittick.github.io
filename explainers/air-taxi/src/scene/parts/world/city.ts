import {
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { PartContext } from '../context';
import type { Uniforms } from './atmosphere';
import { cityMaterial } from './cityMaterial';
import { DOWNTOWN } from './geography';
import { PALETTE, STYLE } from './districts';
import { SHAPES } from './plan';
import type { CityPlan, Placement } from './plan';
import { shapeGeometry, supertall, twisted } from './shapes';

const BATCH = 200;
const Y_AXIS = new Vector3(0, 1, 0);

export interface CityInstance {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly yaw: number;
  readonly style: number;
  readonly color: string;
  readonly lit: number;
}

export function* instancedOf(
  context: PartContext,
  geometry: BufferGeometry,
  material: Material,
  items: readonly CityInstance[],
): Steps<InstancedMesh> {
  const mesh = new InstancedMesh(context.tracker.track(geometry), material, items.length);
  const info = new Float32Array(items.length * 4);
  const colors = new Float32Array(items.length * 3);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const size = new Vector3();
  const color = new Color();
  for (let i = 0; i < items.length; i += 1) {
    const p = items[i];
    turn.setFromAxisAngle(Y_AXIS, p.yaw);
    mesh.setMatrixAt(i, matrix.compose(at.set(p.x, p.y ?? 0, p.z), turn, size.set(p.w, p.h, p.d)));
    info.set([(p.x * 0.013 + p.z * 0.007) % 97, p.style, p.lit, (i % 7) / 7], i * 4);
    color.set(p.color).toArray(colors, i * 3);
    if (i % BATCH === BATCH - 1) yield;
  }
  geometry.setAttribute('aInfo', new InstancedBufferAttribute(info, 4));
  geometry.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));
  mesh.computeBoundingSphere();
  return mesh;
}

function thinned(items: readonly Placement[], plan: CityPlan, software: boolean): Placement[] {
  if (!software) return [...items];
  return items.filter((item, i) => i % 2 === 0 && !plan.far.has(item));
}

const LANDMARK_YAW = 0.4;

function landmark(x: number, z: number): CityInstance {
  return {
    x,
    z,
    w: 1,
    d: 1,
    h: 1,
    yaw: LANDMARK_YAW,
    style: STYLE.glass,
    color: PALETTE.glass[3],
    lit: 0.55,
  };
}

export interface CityMaterials {
  readonly solid: Material;
  readonly leafy: Material;
}

export function cityMaterials(context: PartContext, uniforms: Uniforms): CityMaterials {
  return {
    solid: cityMaterial(context, uniforms),
    leafy: cityMaterial(context, uniforms, DoubleSide),
  };
}

export function* buildCity(
  context: PartContext,
  { solid, leafy }: CityMaterials,
  plan: CityPlan,
): Steps<Group> {
  const group = new Group();
  group.name = 'city';
  for (const shape of SHAPES) {
    const items = thinned(plan.shapes[shape], plan, context.software);
    if (!items.length) continue;
    const material = shape === 'palm' ? leafy : solid;
    group.add(yield* instancedOf(context, shapeGeometry(shape), material, items));
    yield;
  }
  group.add(yield* instancedOf(context, supertall(), solid, [landmark(DOWNTOWN.x, DOWNTOWN.z)]));
  yield;
  const [tx, tz] = plan.twisted;
  group.add(
    yield* instancedOf(context, twisted(), solid, [
      { ...landmark(tx, tz), color: PALETTE.fins[1], style: STYLE.fins },
    ]),
  );
  return group;
}
