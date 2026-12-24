import type { Box3, Camera, DirectionalLight, Group, Object3D, WebGLRenderer } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId, RegionId } from '../ids';
import type { SceneGroup } from './parts/context';
import type { DetailBuilder, DetailId, Shot } from './parts/detail';
import { composeSpaceStation } from './spaceStationAssembly';

export type Compile = (object: Object3D) => Promise<unknown>;

export interface AssemblyResources {
  materials: MaterialLibrary<SceneGroup>;
  sun: DirectionalLight;
  renderer: Pick<WebGLRenderer, 'shadowMap' | 'toneMappingExposure'>;
  camera: Camera;
  software: boolean;
  invalidate(): void;
}

export interface Assembly {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, shot: Shot): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  region(id: RegionId): Box3;
  compileDetailsWith(compile: Compile): void;
  addDetail(id: DetailId, build: DetailBuilder): Promise<void>;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return composeSpaceStation(resources, state);
}
