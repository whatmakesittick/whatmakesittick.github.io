import { ShaderMaterial, Vector2 } from 'three';
import type {
  Camera,
  Color,
  IUniform,
  Object3D,
  ShaderMaterialParameters,
  WebGLRenderer,
} from 'three';
import type { PartGroup } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, PartId, Point } from '../../ids';
import { undeveloped } from '../shaders/filmShader';
import type { Air } from './air';

export type Uniforms = Record<string, IUniform>;
export type SceneGroup = PartGroup<PartId>;
export type Quality = 'software' | 'small' | 'full';

export interface PartContext extends MeshContext<SceneGroup> {
  readonly quality: Quality;
  readonly stillness: boolean;
  readonly air: Air;
  readonly shared: Uniforms;
  readonly anchors: Map<PartId, Object3D>;
}

export interface SceneUnit {
  setState(state: AssemblyState): void;
  update?(deltaSeconds: number): boolean;
  run?(deltaSeconds: number): void;
}

export interface Shading extends ShaderMaterialParameters {
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export type Shared = Pick<PartContext, 'materials' | 'tracker' | 'shared'>;

export function shaded(
  context: Shared,
  group: SceneGroup,
  uniforms: Uniforms,
  shading: Shading,
): ShaderMaterial {
  return registered(
    context,
    group,
    new ShaderMaterial({
      toneMapped: false,
      ...shading,
      uniforms: { ...context.shared, ...uniforms },
    }),
  );
}

export function displayTone(tone: string): Color {
  return undeveloped(tone);
}

export function unpicked<O extends Object3D>(object: O): O {
  object.frustumCulled = false;
  object.raycast = () => undefined;
  return object;
}

export function named(
  { anchors }: Pick<PartContext, 'anchors'>,
  part: PartId,
  parent: Object3D,
  at: Point = [0, 0, 0],
): Object3D {
  const anchor = anchorAt(parent, ...at);
  anchors.set(part, anchor);
  return anchor;
}

export interface Lens {
  readonly uView: { value: Vector2 };
  readonly uPixel: { value: number };
  measure(renderer: WebGLRenderer, camera: Camera): void;
}

const PIXELS_UP = 5;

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
      uPixel.value = (camera.projectionMatrix.elements[PIXELS_UP] * uView.value.y) / 2;
    },
  };
}
