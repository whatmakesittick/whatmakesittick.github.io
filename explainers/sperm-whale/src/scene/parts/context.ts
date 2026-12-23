import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';

export interface PartContext extends MeshContext {
  readonly textures: SceneTextures;
}
