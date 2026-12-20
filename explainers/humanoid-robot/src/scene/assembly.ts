import type { Box3, Group, Object3D, Texture, Vector3 } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AssemblyState, ChaseTarget, PartId, RegionId } from '../ids';
import { ACTIVE_BUILDERS } from './parts/active';
import { composeAssembly } from './compose';
import { PLACEHOLDER_BUILDERS } from './placeholderAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  camera: Vector3;
  environment?: Texture | null;
  software?: boolean;
  invalidate?: () => void;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  anchor(id: AnchorId): Object3D;
  region(id: RegionId): Box3;
  chaseTarget(): ChaseTarget;
  floorAt(x: number, z: number): number;
  warmUp?(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return composeAssembly(resources, state, { ...PLACEHOLDER_BUILDERS, ...ACTIVE_BUILDERS });
}
