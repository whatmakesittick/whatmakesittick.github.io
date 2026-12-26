import { HemisphereLight } from 'three';
import type { Scene } from 'three';
import { aimLights } from '@core/scene/lighting';
import type { LightAim, LightName, Lighting } from '@core/scene/lighting';
import { SUN } from '../model/layout';

const DISTANCE = 400;
const ENVIRONMENT = 0.16;

const AIMS: Readonly<Record<LightName, LightAim>> = {
  key: { color: '#ffc58a', intensity: 3.6, direction: SUN },
  fill: { color: '#7fa6de', intensity: 0.5, direction: [0.35, 0.5, 1] },
  rim: { color: '#5d7fb0', intensity: 0.35, direction: [0.6, 0.6, -0.8] },
};
const DUSK_AIR = { sky: '#3a5578', ground: '#10141f', intensity: 1.6 } as const;

export function starlinkLight(lighting: Pick<Lighting, LightName>, scene: Scene): () => void {
  const { environmentIntensity } = scene;
  const restoreLights = aimLights(lighting, AIMS, DISTANCE);
  scene.environmentIntensity = ENVIRONMENT;
  const dusk = new HemisphereLight(DUSK_AIR.sky, DUSK_AIR.ground, DUSK_AIR.intensity);
  scene.add(dusk);
  return () => {
    restoreLights();
    dusk.removeFromParent();
    dusk.dispose();
    scene.environmentIntensity = environmentIntensity;
  };
}
