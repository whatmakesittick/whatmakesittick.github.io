import type { Texture } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';

export interface BuildContext {
  materials: MaterialLibrary;
  textures: SceneTextures;
  tracker: ResourceTracker;
  environment: Texture;
  invalidate: () => void;
}
