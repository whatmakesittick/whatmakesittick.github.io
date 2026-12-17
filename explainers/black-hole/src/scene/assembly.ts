import type { Box3, Group, Object3D, WebGLRenderer } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AssemblyState, PartId, RegionId } from '../ids';
import { BlackHoleAssembly } from './blackHoleAssembly';

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  renderer: WebGLRenderer;
  lensMaxPixels: number;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  anchor(id: AnchorId): Object3D;
  region(id: RegionId): Box3;
  prepare(): Promise<void>;
  dispose(): void;
}

export function createAssembly(resources: AssemblyResources, state: AssemblyState): Assembly {
  return new BlackHoleAssembly(resources, state);
}
