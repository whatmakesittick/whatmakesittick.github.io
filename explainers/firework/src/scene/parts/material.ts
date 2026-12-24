import {
  AdditiveBlending,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OneMinusSrcColorFactor,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
} from 'three';
import type { ShaderMaterialParameters } from 'three';
import { registered } from '@core/scene/meshes';
import type { PartName, PartContext } from './context';

type Uniforms = ShaderMaterialParameters['uniforms'];

export const GLASSY = { transparent: true, depthWrite: false } as const;

export const ADDED = { ...GLASSY, blending: AdditiveBlending } as const;

export const MIXED = { ...GLASSY, blending: CustomBlending, blendSrc: OneFactor } as const;

export const LAID_OVER = { ...MIXED, blendDst: OneMinusSrcAlphaFactor } as const;

export const SCREEN_LIGHT = { ...MIXED, blendDst: OneMinusSrcColorFactor } as const;

export type Shaders = readonly [vertex: string, fragment: string];

export function shaded(
  context: PartContext,
  group: PartName,
  shaders: Shaders,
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

export function glowSprite(
  context: PartContext,
  group: PartName,
  color: string,
  size: number,
): Sprite {
  const map = context.textures.glow;
  const sprite = new Sprite(
    registered(context, group, new SpriteMaterial({ map, color, toneMapped: false, ...ADDED })),
  );
  sprite.scale.setScalar(size);
  return sprite;
}

export function neverHit(): void {}
