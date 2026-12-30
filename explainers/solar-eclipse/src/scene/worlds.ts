import type { DirectionalLight, Group, Object3D, WebGLRenderer } from 'three';
import type { EarthData } from '@core/earth/earthData';
import type { MoonData, MoonImages } from '@core/moon/moonData';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { SceneTextures } from '@core/scene/textures';
import type {
  GroundReading,
  GroundView,
  PartId,
  SpaceReading,
  SpaceView,
  SunReading,
  SunView,
} from '../ids';
import type { RimProfile } from '../model';
import type { EarthImages, EarthPictures } from './geometry/earthPictures';
import type { StraitGrid } from './geometry/straitData';

export type Compile = (object: Object3D) => void;

export type MapRenderer = Pick<WebGLRenderer, 'render' | 'getRenderTarget' | 'setRenderTarget'>;

export interface WorldResources {
  readonly renderer: MapRenderer;
  readonly materials: MaterialLibrary;
  readonly textures: SceneTextures;
  readonly software: boolean;
  readonly small: boolean;
  readonly stillness: boolean;
}

export interface World<Reading, View> {
  readonly root: Group;
  setState(reading: Reading, view: View): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  warmUp(compile: Compile): void;
  dispose(): void;
}

export interface SpaceMaps {
  readonly earth: EarthImages;
  readonly trackBox: EarthPictures['trackBox'];
  readonly moon: MoonImages;
  readonly moonHeights: Pick<MoonData, 'lowestKm' | 'highestKm'>;
}

export interface SpaceWorld extends World<SpaceReading, SpaceView> {
  readonly sunLight: DirectionalLight;
  dress(maps: SpaceMaps): Steps<void>;
}

export type GroundWorld = World<GroundReading, GroundView>;

export type SunWorld = World<SunReading, SunView>;

export async function loadCoasts(): Promise<EarthData> {
  const { earthData } = await import('@core/earth/earth.data');
  return earthData;
}

export async function loadSpaceMaps(): Promise<SpaceMaps> {
  const [{ earthData }, { moonData }, { readEarth }, { readMoon }] = await Promise.all([
    import('./geometry/earth.data'),
    import('@core/moon/moon.data'),
    import('./geometry/earthPictures'),
    import('@core/moon/moonData'),
  ]);
  const [earth, moon] = await Promise.all([readEarth(earthData), readMoon(moonData)]);
  const { lowestKm, highestKm } = moonData;
  return { earth, trackBox: earthData.trackBox, moon, moonHeights: { lowestKm, highestKm } };
}

export async function loadStrait(): Promise<StraitGrid> {
  const [{ straitData }, { readStrait }] = await Promise.all([
    import('./geometry/strait.data'),
    import('./geometry/straitData'),
  ]);
  return readStrait(straitData);
}

export async function loadRim(): Promise<RimProfile> {
  const [{ moonRimData }, { readRimHeights }] = await Promise.all([
    import('./geometry/moonRim.data'),
    import('./geometry/moonRimData'),
  ]);
  return { heights: readRimHeights(moonRimData) };
}

export async function openSpace(
  resources: WorldResources,
  first: SpaceReading,
  view: SpaceView,
): Promise<Steps<SpaceWorld>> {
  const [{ composeSpace }, coasts] = await Promise.all([
    import('./placeholder/space'),
    loadCoasts(),
  ]);
  return composeSpace(resources, first, view, coasts);
}

export async function openGround(
  resources: WorldResources,
  first: GroundReading,
  view: GroundView,
): Promise<Steps<GroundWorld>> {
  const [{ composeGround }, strait] = await Promise.all([
    import('./placeholder/ground'),
    loadStrait(),
  ]);
  return composeGround(resources, first, view, strait);
}

export async function openSun(
  resources: WorldResources,
  first: SunReading,
  view: SunView,
): Promise<Steps<SunWorld>> {
  const [{ composeSun }, rim] = await Promise.all([import('./placeholder/sun'), loadRim()]);
  return composeSun(resources, first, view, rim);
}
