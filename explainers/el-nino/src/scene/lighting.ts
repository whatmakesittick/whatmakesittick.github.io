import type { Scene } from 'three';
import { aimLights } from '@core/scene/lighting';
import type { LightAim, LightName, Lighting } from '@core/scene/lighting';
import { KEY_DIRECTION, RIM_DIRECTION } from './constants';

const DISTANCE = 60;
const ENVIRONMENT = 0.35;

const AIMS: Readonly<Record<LightName, LightAim>> = {
  key: { color: '#ffe6c8', intensity: 2.9, direction: KEY_DIRECTION },
  fill: { color: '#8fb6d8', intensity: 0.55, direction: [0.85, 0.25, 0.5] },
  rim: { color: '#a9cdf2', intensity: 1.9, direction: RIM_DIRECTION },
};

export function elNinoLight(lighting: Pick<Lighting, LightName>, scene: Scene): () => void {
  const { environmentIntensity } = scene;
  const restoreLights = aimLights(lighting, AIMS, DISTANCE);
  scene.environmentIntensity = ENVIRONMENT;
  return () => {
    restoreLights();
    scene.environmentIntensity = environmentIntensity;
  };
}
