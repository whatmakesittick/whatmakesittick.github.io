import type { Group, Object3D, WebGLRenderer } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId } from '../ids';
import type { StarCatalogue } from './geometry/starData';

export type Compile = (object: Object3D) => void;

export type MapRenderer = Pick<
  WebGLRenderer,
  'render' | 'getRenderTarget' | 'setRenderTarget' | 'getDrawingBufferSize'
>;

export interface WorldResources {
  readonly renderer: MapRenderer;
  readonly materials: MaterialLibrary;
  readonly textures: SceneTextures;
  readonly software: boolean;
  readonly small: boolean;
  readonly stillness: boolean;
}

export interface World {
  readonly root: Group;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  warmUp(compile: Compile): void;
  dispose(): void;
}

export interface GroundWorld extends World {
  dress(stars: StarCatalogue): Steps<void>;
}

export async function loadStars(): Promise<StarCatalogue> {
  const [{ starsData }, { readStars }] = await Promise.all([
    import('./geometry/stars.data'),
    import('./geometry/starData'),
  ]);
  return readStars(starsData);
}

export async function openGround(
  resources: WorldResources,
  first: AssemblyState,
): Promise<Steps<GroundWorld>> {
  const { composeGround } = await import('./ground');
  return composeGround(resources, first);
}

export async function openOrbit(
  resources: WorldResources,
  first: AssemblyState,
): Promise<Steps<World>> {
  const [{ composeOrbit }, { readNightEarth }, { nightEarthData }] = await Promise.all([
    import('./orbit'),
    import('./geometry/nightEarthData'),
    import('./geometry/nightEarth.data'),
  ]);
  return composeOrbit(resources, first, await readNightEarth(nightEarthData));
}

export async function openField(
  resources: WorldResources,
  first: AssemblyState,
): Promise<Steps<World>> {
  const { composeField } = await import('./field');
  return composeField(resources, first);
}
