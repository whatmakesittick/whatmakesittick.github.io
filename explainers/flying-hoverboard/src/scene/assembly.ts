import type { Group, Object3D } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AssemblyState, PartId } from '../ids';
import { createFlyingHoverboardAssembly } from './flyingHoverboardAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  invalidate?: () => void;
  compile?: Compile;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  anchor(id: AnchorId): Object3D;
  warmUp?(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return createFlyingHoverboardAssembly(resources, state);
}
