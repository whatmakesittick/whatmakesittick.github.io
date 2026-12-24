import {
  AdditiveBlending,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';
import type { ShaderMaterialParameters } from 'three';
import { registered } from '@core/scene/meshes';
import type { Group, PartContext } from './context';

type Uniforms = ShaderMaterialParameters['uniforms'];

export const ADDED = {
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
} as const;

export const LAID_OVER = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

export function shaded(
  context: PartContext,
  group: Group,
  shaders: readonly [vertex: string, fragment: string],
  uniforms: object,
  options: ShaderMaterialParameters = {},
): ShaderMaterial {
  const [vertexShader, fragmentShader] = shaders;
  return registered(
    context,
    group,
    new ShaderMaterial({
      ...options,
      vertexShader,
      fragmentShader,
      uniforms: { ...uniforms } as Uniforms,
    }),
  );
}
