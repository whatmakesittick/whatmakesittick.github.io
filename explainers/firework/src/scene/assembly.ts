import type { Box3, Group, Object3D } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AreaShape, AssemblyState, CameraView, PartId, RegionId } from '../ids';
import { composeFirework } from './fireworkAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  software: boolean;
  stillness: boolean;
}

export interface CloseUpSubject {
  look(): string;
  showAlone(draw: () => void): void;
}

export interface Assembly {
  readonly root: Group;
  readonly closeUp: CloseUpSubject;
  setState(state: AssemblyState): void;
  show(view: CameraView, shape: AreaShape): void;
  setFlash(strength: number): void;
  update(deltaSeconds: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  anchor(id: AnchorId): Object3D;
  region(id: RegionId): Box3;
  warmUp(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return composeFirework(resources, state);
}
