import type { Box3, Group, Object3D } from 'three';
import type { EarthData } from '@core/earth/earthData';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AreaShape, AssemblyState, PartId, RegionId } from '../ids';
import { composeStarlink } from './starlinkAssembly';

export type Compile = (object: Object3D) => void;

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  software: boolean;
  stillness: boolean;
  earth: EarthData;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  drawnHeightKm(): number;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  region(id: RegionId, shape: AreaShape): Box3;
  warmUp(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return composeStarlink(resources, state);
}
