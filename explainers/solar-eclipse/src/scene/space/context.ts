import {
  AdditiveBlending,
  CustomBlending,
  DoubleSide,
  MaxEquation,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';
import type { IUniform, Object3D, ShaderMaterialParameters } from 'three';
import type { PartGroup } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { PartId } from '../../ids';
import type { ShadowUniforms } from '../shadowGlsl';
import type { WorldResources } from '../worlds';
import type { Upload } from './parts/upload';

export type SpaceGroup = PartGroup<PartId>;
export type Uniforms = Record<string, IUniform>;

export interface SpaceContext extends MeshContext<SpaceGroup>, Omit<WorldResources, 'materials'> {
  readonly shadow: ShadowUniforms;
  readonly anchors: Map<PartId, Object3D>;
  readonly upload: Upload;
}

export interface Shading extends ShaderMaterialParameters {
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export const GLOWING = {
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
} as const;

export const BRIGHTEST = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendEquation: MaxEquation,
  blendSrc: OneFactor,
  blendDst: OneFactor,
} as const;

export const COVERING = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  side: DoubleSide,
} as const;

export function shaded(
  context: SpaceContext,
  group: SpaceGroup,
  uniforms: Uniforms,
  shading: Shading,
): ShaderMaterial {
  const all = { ...context.shadow, ...uniforms };
  return registered(context, group, new ShaderMaterial({ ...shading, uniforms: all }));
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
