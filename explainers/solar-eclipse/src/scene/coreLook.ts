import { NoToneMapping } from 'three';
import type { Scene, WebGLRenderer } from 'three';
import { LIGHT_NAMES } from '@core/scene/lighting';
import type { LightName, Lighting } from '@core/scene/lighting';

type Renderer = Pick<WebGLRenderer, 'shadowMap' | 'toneMapping'>;

export function leaveLightToTheWorlds(
  lighting: Pick<Lighting, LightName>,
  scene: Scene,
  renderer: Renderer,
): () => void {
  const { environmentIntensity } = scene;
  const { toneMapping } = renderer;
  const { enabled } = renderer.shadowMap;
  const setCoreLights = (visible: boolean) =>
    LIGHT_NAMES.forEach((name) => {
      lighting[name].visible = visible;
    });
  setCoreLights(false);
  scene.environmentIntensity = 0;
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = NoToneMapping;
  return () => {
    setCoreLights(true);
    scene.environmentIntensity = environmentIntensity;
    renderer.shadowMap.enabled = enabled;
    renderer.toneMapping = toneMapping;
  };
}
