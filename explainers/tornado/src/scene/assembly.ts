import type { Box3, Group, Object3D, WebGLRenderer } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Dial } from '@core/scene/pace';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AreaShape, AssemblyState, LandAt, PartId, RegionId } from '../ids';
import type { HeightGrids } from './geometry/land';
import { composeTornado, prairieSurroundings } from './tornadoAssembly';

export type Compile = (object: Object3D) => void;

export interface Surroundings {
  readonly landAt: LandAt;
  readonly grids: HeightGrids;
}

export interface AssemblyResources {
  readonly materials: MaterialLibrary;
  readonly textures: SceneTextures;
  readonly software: boolean;
  readonly small: boolean;
  readonly stillness: boolean;
  readonly film: Dial;
}

export interface Assembly {
  readonly root: Group;
  readonly landAt: LandAt;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number, airMoves: boolean): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  region(id: RegionId, shape: AreaShape): Box3;
  cover(): Box3 | null;
  prepare(renderer: WebGLRenderer): Promise<void>;
  furnish(renderer: WebGLRenderer): Promise<void>;
  redraw(renderer: WebGLRenderer): void;
  warmUp(compile: Compile): void;
  dispose(): void;
}

export function loadSurroundings(): Promise<Surroundings> {
  return prairieSurroundings();
}

export function createAssembly(
  resources: AssemblyResources,
  surroundings: Surroundings,
  state: AssemblyState,
): Steps<Assembly> {
  return composeTornado(resources, surroundings, state);
}
