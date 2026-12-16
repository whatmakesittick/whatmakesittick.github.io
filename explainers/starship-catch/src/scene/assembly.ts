import type { Box3, Group, Object3D, Vector3 } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId } from '../ids';
import { createStarshipCatchAssembly } from './starshipCatchAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  camera: Vector3;
  invalidate?: () => void;
}

export interface Assembly {
  readonly root: Group;
  readonly beam: Object3D;
  readonly bounds: Box3;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  warmUp?(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return createStarshipCatchAssembly(resources, state);
}
