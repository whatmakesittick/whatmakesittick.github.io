import type { Box3, Group, Object3D, Vector3 } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { AnchorId, AssemblyState, PartId, RegionId } from '../ids';
import { composeFusionReactor } from './fusionReactorAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  camera: Vector3;
  software?: boolean;
}

export interface Assembly {
  readonly root: Group;
  readonly dim: number;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  anchor(id: AnchorId): Object3D;
  region(id: RegionId): Box3;
  floorAt(x: number, z: number): number;
  warmUp?(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return composeFusionReactor(resources, state);
}
