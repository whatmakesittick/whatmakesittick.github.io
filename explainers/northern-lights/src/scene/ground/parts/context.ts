import { Mesh, ShaderMaterial } from 'three';
import type { BufferGeometry, IUniform, Material, ShaderMaterialParameters } from 'three';
import type { PartGroup } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { PartId } from '../../../ids';
import type { Noise } from '../geometry/noise';
import type { Relief } from '../geometry/relief';
import type { GroundUniforms } from '../lighting';

export interface GroundContext extends MeshContext<PartGroup<PartId>> {
  readonly uniforms: GroundUniforms;
  readonly noise: Noise;
  readonly relief: Relief;
  readonly plain: boolean;
}

export function shaded(
  context: Pick<GroundContext, 'materials' | 'tracker' | 'uniforms'>,
  group: PartGroup<PartId>,
  shading: ShaderMaterialParameters,
  uniforms: Record<string, IUniform> = {},
): ShaderMaterial {
  const all = { ...context.uniforms, ...uniforms };
  return registered(context, group, new ShaderMaterial({ ...shading, uniforms: all }));
}

export function drawn(
  { tracker }: Pick<GroundContext, 'tracker'>,
  name: string,
  geometry: BufferGeometry,
  material: Material,
  layer: number,
): Mesh {
  const mesh = new Mesh(tracker.track(geometry), material);
  mesh.name = name;
  mesh.renderOrder = layer;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}
