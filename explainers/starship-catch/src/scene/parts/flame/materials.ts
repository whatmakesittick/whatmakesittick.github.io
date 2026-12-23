import { AdditiveBlending, DoubleSide, NormalBlending, ShaderMaterial } from 'three';
import type { IUniform, Texture } from 'three';
import { registered } from '@core/scene/meshes';
import type { PartContext } from '../context';

const TRANSLUCENT = 0.99;

export type Uniforms = Record<string, IUniform>;

export type Blend = 'add' | 'cover' | 'smoke';

export function glowMaterial(
  context: PartContext,
  uniforms: Uniforms,
  vertexShader: string,
  fragmentShader: string,
  blend: Blend = 'add',
): ShaderMaterial {
  return registered(
    context,
    'plume',
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      blending: blend === 'add' ? AdditiveBlending : NormalBlending,
      premultipliedAlpha: blend === 'cover',
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: TRANSLUCENT,
      forceSinglePass: true,
    }),
  );
}

export interface Flow {
  readonly uTime: IUniform<number>;
  readonly uNoise: IUniform<Texture>;
}

export function value<T>(initial: T): IUniform<T> {
  return { value: initial };
}
