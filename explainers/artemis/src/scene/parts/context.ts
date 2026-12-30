import {
  AdditiveBlending,
  CustomBlending,
  DoubleSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { IUniform, Object3D, ShaderMaterialParameters, Mesh } from 'three';
import type { PartGroup } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId } from '../../ids';
import type { Air } from './air';

export type SceneGroup = PartGroup<PartId>;
export type Uniforms = Record<string, IUniform>;
export type Anchors = Map<PartId, Object3D>;

export interface PartContext extends MeshContext<SceneGroup> {
  readonly textures: SceneTextures;
  readonly software: boolean;
  readonly stillness: boolean;
  readonly anchors: Anchors;
  readonly air: Air;
}

export interface SceneUnit {
  setState(state: AssemblyState): void;
  update?(deltaSeconds: number): boolean;
}

export const GLOWING = {
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  side: DoubleSide,
} as const;

export const COVERING = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  side: DoubleSide,
} as const;

export interface Shading extends ShaderMaterialParameters {
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export function shaded(
  context: PartContext,
  group: SceneGroup,
  uniforms: Uniforms,
  shading: Shading,
): ShaderMaterial {
  return registered(
    context,
    group,
    new ShaderMaterial({ ...shading, uniforms: { ...context.air.uniforms, ...uniforms } }),
  );
}

export function unpicked<M extends Mesh>(mesh: M): M {
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}

export function vector(): IUniform<Vector3> {
  return { value: new Vector3() };
}

export function level(value = 0): IUniform<number> {
  return { value };
}
