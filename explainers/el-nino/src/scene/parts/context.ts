import { Color, DoubleSide, NormalBlending, ShaderMaterial } from 'three';
import type { IUniform, ShaderMaterialParameters } from 'three';
import type { PartGroup } from '@core/scene/materials';
import { clamp } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';
import type { OceanFields } from './fields';

export type PartName = PartGroup<PartId>;

export type Uniforms = Record<string, IUniform>;

export interface PartContext extends MeshContext<PartName> {
  readonly textures: SceneTextures;
  readonly software: boolean;
  readonly stillness: boolean;
  readonly fields: OceanFields;
}

const FADED_SATURATION = 0.35;

export const DIMMED_GLSL = /* glsl */ `
uniform vec3 uTone;
vec3 dimmed(vec3 colour) {
  float grey = dot(colour, vec3(.2126, .7152, .0722));
  return mix(vec3(grey), colour, mix(${FADED_SATURATION}, 1., uTone.g)) * uTone;
}
`;

export const SEE_THROUGH = {
  transparent: true,
  depthWrite: false,
  blending: NormalBlending,
  side: DoubleSide,
} as const;

type TintedShader = ShaderMaterial & { color: Color };

export interface Shading extends ShaderMaterialParameters {
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export function shaded(
  context: PartContext,
  group: PartName,
  uniforms: Uniforms,
  shading: Shading,
): TintedShader {
  const color = new Color(1, 1, 1);
  const material = new ShaderMaterial({
    toneMapped: false,
    ...shading,
    fragmentShader: `${DIMMED_GLSL}${shading.fragmentShader}`,
    uniforms: { ...context.fields.uniforms, ...uniforms, uTone: { value: color } },
  });
  return registered(context, group, Object.assign(material, { color }));
}

export function spotlightOn({ materials }: PartContext, part: PartId): number {
  return clamp(materials.emphasisOf(part) - materials.emphasisOf('seaSurface'), 0, 1);
}
