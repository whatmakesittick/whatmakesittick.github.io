import { Mesh, ShaderMaterial } from 'three';
import type { BufferGeometry, IUniform, Object3D, Side } from 'three';
import type { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, LandAt } from '../../ids';
import type { Quality } from '../parts/clouds';

export interface Thing {
  readonly root: Object3D;
  take(state: AssemblyState): void;
  update(stormSeconds: number, tornadoSeconds: number, seconds: number): boolean;
  dispose(): void;
}

export interface ThingContext {
  readonly quality: Quality;
  readonly stillness: boolean;
  readonly landAt: LandAt;
  readonly shared: Readonly<Record<string, IUniform>>;
  readonly land: BufferGeometry;
}

export interface Shading {
  readonly vertexShader: string;
  readonly fragmentShader: string;
  readonly side?: Side;
  readonly transparent?: boolean;
}

export function shaded(
  tracker: ResourceTracker,
  name: string,
  geometry: BufferGeometry,
  shading: Shading,
  uniforms: Record<string, IUniform>,
): Mesh {
  const material = new ShaderMaterial({ ...shading, toneMapped: false, uniforms });
  const mesh = new Mesh(tracker.track(geometry), tracker.track(material));
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}
