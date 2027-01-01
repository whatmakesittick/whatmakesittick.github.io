import type { Box3, Group, Object3D, WebGLRenderer } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AreaShape, AssemblyState, PartId, RegionId } from '../ids';
import type { GroundAt, SummitGround } from './geometry/summitGround';
import type { Pictures } from './geometry/pictures';
import type { Cover } from './labelRoom';
import type { Dial } from '@core/scene/pace';
import type { RushMoment } from './parts/rush';
import { composeVolcano } from './volcanoAssembly';

export type Compile = (object: Object3D) => void;

export interface LiveFilm extends Dial {
  breathe(seconds: number): void;
}

export interface AssemblyResources {
  materials: MaterialLibrary;
  textures: SceneTextures;
  software: boolean;
  small: boolean;
  stillness: boolean;
  film: LiveFilm;
}

export interface Assembly {
  readonly root: Group;
  readonly groundAt: GroundAt;
  landAt(x: number, z: number, inSeconds: number): number;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number, playing?: boolean): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  covers(): readonly Cover[];
  region(id: RegionId, shape: AreaShape): Box3;
  chaseTarget(): Object3D;
  layGround(ground: SummitGround): void;
  hang(pictures: Pictures, renderer: WebGLRenderer): void;
  redraw(renderer: WebGLRenderer): void;
  rush(moment: RushMoment | null): void;
  warmUp(compile: Compile): void;
  dispose(): void;
}

export function createAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return composeVolcano(resources, state);
}
