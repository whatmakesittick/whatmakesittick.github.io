import type { DirectionalLight, Scene, WebGLRenderer } from 'three';
import type { Lighting, LightName } from '@core/scene/lighting';

type SceneRenderer = Pick<WebGLRenderer, 'shadowMap' | 'toneMappingExposure'>;

function keep(light: DirectionalLight): () => void {
  const { intensity, castShadow } = light;
  const color = light.color.clone();
  const position = light.position.clone();
  const target = light.target.position.clone();
  return () => {
    light.intensity = intensity;
    light.castShadow = castShadow;
    light.color.copy(color);
    light.position.copy(position);
    light.target.position.copy(target);
    light.target.updateMatrixWorld();
  };
}

export function onlySunlight(
  { key, fill, rim }: Pick<Lighting, LightName>,
  scene: Pick<Scene, 'environmentIntensity'>,
  renderer: SceneRenderer,
): () => void {
  const restorers = [key, fill, rim].map(keep);
  const { environmentIntensity } = scene;
  const { toneMappingExposure } = renderer;
  const { enabled } = renderer.shadowMap;
  fill.intensity = 0;
  rim.intensity = 0;
  scene.environmentIntensity = 0;
  return () => {
    restorers.forEach((restore) => restore());
    scene.environmentIntensity = environmentIntensity;
    renderer.toneMappingExposure = toneMappingExposure;
    renderer.shadowMap.enabled = enabled;
  };
}
