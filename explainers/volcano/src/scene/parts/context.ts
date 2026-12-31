import { ShaderMaterial, Vector2 } from 'three';
import type {
  Camera,
  Data3DTexture,
  Object3D,
  ShaderMaterialParameters,
  WebGLRenderer,
} from 'three';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { Air, Uniforms } from './air';

export type GroundAt = (east: number, south: number) => number;

export interface EffectContext extends MeshContext {
  readonly air: Air;
  readonly noise: Data3DTexture;
  readonly software: boolean;
}

export interface Shading extends ShaderMaterialParameters {
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export function shaded(
  context: EffectContext,
  group: string,
  uniforms: Uniforms,
  shading: Shading,
): ShaderMaterial {
  const uNoise = { value: context.noise };
  return registered(
    context,
    group,
    new ShaderMaterial({
      toneMapped: false,
      ...shading,
      uniforms: { ...context.air.uniforms, uNoise, ...uniforms },
    }),
  );
}

export function unpicked<O extends Object3D>(object: O): O {
  object.frustumCulled = false;
  object.raycast = () => undefined;
  return object;
}

export interface Lens {
  readonly uView: { value: Vector2 };
  readonly uPixel: { value: number };
  measure(renderer: WebGLRenderer, camera: Camera): void;
}

export function createLens(): Lens {
  const uView = { value: new Vector2(1, 1) };
  const uPixel = { value: 1 };
  return {
    uView,
    uPixel,
    measure(renderer, camera) {
      const target = renderer.getRenderTarget();
      if (target) uView.value.set(target.width, target.height);
      else renderer.getDrawingBufferSize(uView.value);
      uPixel.value = (camera.projectionMatrix.elements[5] * uView.value.y) / 2;
    },
  };
}
