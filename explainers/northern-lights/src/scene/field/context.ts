import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';
import type { IUniform, Object3D, ShaderMaterialParameters, Vector2 } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { Flow } from './flow';
import type { WorldResources } from '../worlds';

export type Uniforms = Record<string, IUniform>;

export interface FieldContext extends MeshContext, Omit<WorldResources, 'materials'> {
  readonly flow: Flow;
  readonly shared: {
    readonly uView: { readonly value: Vector2 };
    readonly uNose: { value: number };
  };
}

export const GLOWING = {
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: AdditiveBlending,
  side: DoubleSide,
} as const;

export function shaded(
  context: Pick<FieldContext, 'materials' | 'tracker' | 'shared'>,
  uniforms: Uniforms,
  shading: ShaderMaterialParameters,
): ShaderMaterial {
  const all = { ...context.shared, ...uniforms };
  return registered(context, UNDIMMED_GROUP, new ShaderMaterial({ ...shading, uniforms: all }));
}

export function unpicked<Shape extends Object3D>(object: Shape, layer: number): Shape {
  object.frustumCulled = false;
  object.raycast = () => undefined;
  object.renderOrder = layer;
  return object;
}

export function level(value = 0): IUniform<number> {
  return { value };
}

type Fields = Readonly<Record<string, readonly [width: number, values: ArrayLike<number>]>>;

export function geometryOf(fields: Fields, index: readonly number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  Object.entries(fields).forEach(([name, [width, values]]) => {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), width));
  });
  geometry.setIndex([...index]);
  return geometry;
}

export function instancedOf(plain: BufferGeometry, fields: Fields): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  Object.entries(plain.attributes).forEach(([name, values]) => geometry.setAttribute(name, values));
  geometry.setIndex(plain.getIndex());
  Object.entries(fields).forEach(([name, [width, values]]) => {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), width));
    geometry.instanceCount = values.length / width;
  });
  return geometry;
}

export function quad(): BufferGeometry {
  return geometryOf(
    { position: [3, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]] },
    [0, 1, 2, 0, 2, 3],
  );
}

export function ribbon(steps: number): BufferGeometry {
  const corners = Array.from({ length: steps }, (_, step) => [step, -1, 0, step, 1, 0]).flat();
  const index = Array.from({ length: steps - 1 }, (_, step) =>
    [0, 1, 2, 1, 3, 2].map((corner) => step * 2 + corner),
  ).flat();
  return geometryOf({ position: [3, corners] }, index);
}

export function drawn(
  context: Pick<FieldContext, 'tracker'>,
  geometry: BufferGeometry,
  material: ShaderMaterial,
  name: string,
  layer: number,
): Mesh {
  const mesh = unpicked(new Mesh(context.tracker.track(geometry), material), layer);
  mesh.name = name;
  return mesh;
}
