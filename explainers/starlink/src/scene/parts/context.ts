import {
  AdditiveBlending,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  DoubleSide,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Camera, IUniform, Object3D, ShaderMaterialParameters, WebGLRenderer } from 'three';
import type { PartGroup } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { PartId } from '../../ids';
import { EARTH_RADIUS } from '../../model/scale';

export type SceneGroup = PartGroup<PartId>;

export type Uniforms = Record<string, IUniform>;

export interface PartContext extends MeshContext<SceneGroup> {
  readonly software: boolean;
  readonly stillness: boolean;
  readonly screen: Screen;
  readonly anchors: Map<PartId, Object3D>;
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

export class Screen {
  readonly uniforms = {
    uTime: { value: 0 },
    uPixel: { value: 0 },
    uDensity: { value: 1 },
    uMiddle: { value: new Vector3(0, -EARTH_RADIUS, 0) },
  };
  private readonly size = new Vector2();

  readonly measure = (renderer: WebGLRenderer, _scene: unknown, camera: Camera): void => {
    const { uPixel, uDensity } = this.uniforms;
    const { height } = renderer.getSize(this.size);
    uDensity.value = renderer.getPixelRatio();
    uPixel.value = 2 / (camera.projectionMatrix.elements[5] * height);
  };
}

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
  const material = new ShaderMaterial({
    toneMapped: false,
    ...shading,
    uniforms: { ...context.screen.uniforms, ...uniforms },
  });
  return registered(context, group, material);
}
