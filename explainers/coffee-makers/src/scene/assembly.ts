import type { Box3, Group, Object3D, Vector3 } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId, RegionId } from '../ids';
import { createPlaceholderAssembly } from './placeholderAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  invalidate?: () => void;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, camera: Vector3): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  region(id: RegionId): Box3;
  warmUp?(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return createPlaceholderAssembly(resources, state);
}
