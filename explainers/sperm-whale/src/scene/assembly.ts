import type { Box3, Group, Object3D, Vector3 } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AssemblyState, PartId, RegionId } from '../ids';
import type { AttachableWhale } from './parts/anatomy/anatomy';
import type { PartContext } from './parts/context';
import type { Anatomy } from './parts/contracts';
import type { WaterLight } from './parts/sea/waterLight';
import type { WhaleMeshSet } from './parts/whale/meshData';
import { createSpermWhaleAssembly } from './spermWhaleAssembly';

export type AnatomyLoader = (
  context: PartContext,
  whale: AttachableWhale,
  light: WaterLight,
) => Promise<Anatomy>;

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  mesh: WhaleMeshSet;
  loadAnatomy?: AnatomyLoader;
  invalidate?: () => void;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, camera: Vector3): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  anchor(id: AnchorId): Object3D;
  region(id: RegionId): Box3;
  chaseTarget(): Object3D | null;
  warmUp?(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return createSpermWhaleAssembly(resources, state);
}
