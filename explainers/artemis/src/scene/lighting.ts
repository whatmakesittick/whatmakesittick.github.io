import type { Scene, WebGLRenderer } from 'three';
import { LIGHT_NAMES } from '@core/scene/lighting';
import type { LightName, Lighting } from '@core/scene/lighting';

type ShadowRenderer = Pick<WebGLRenderer, 'shadowMap'>;

const ENVIRONMENT = 0.16;

export function artemisLight(
  lighting: Pick<Lighting, LightName>,
  scene: Scene,
  { shadowMap }: ShadowRenderer,
): () => void {
  const { environmentIntensity } = scene;
  const { enabled } = shadowMap;
  const setCoreLights = (visible: boolean) =>
    LIGHT_NAMES.forEach((name) => {
      lighting[name].visible = visible;
    });
  setCoreLights(false);
  scene.environmentIntensity = ENVIRONMENT;
  shadowMap.enabled = true;
  return () => {
    setCoreLights(true);
    scene.environmentIntensity = environmentIntensity;
    shadowMap.enabled = enabled;
  };
}
