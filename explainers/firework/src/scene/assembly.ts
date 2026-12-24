import type { Box3, Group, Object3D, Vector3 } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AreaShape, AssemblyState, CameraView, PartId, RegionId } from '../ids';
import { composePlaceholder } from './placeholderAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  camera: Vector3;
  software?: boolean;
  stillness?: boolean;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  show(view: CameraView, shape: AreaShape): void;
  setFlash(strength: number): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  anchor(id: AnchorId): Object3D;
  region(id: RegionId): Box3;
  warmUp?(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return composePlaceholder(resources, state);
}
