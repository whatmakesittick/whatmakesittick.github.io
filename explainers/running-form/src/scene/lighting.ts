import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';
import { SUN_DIR } from '../model/layout';

const SUN_DISTANCE_M = 100;

const RUN_LIGHT: Record<LightName, LightSetting> = {
  key: {
    color: '#ffd9b5',
    intensity: 2.6,
    position: [
      SUN_DIR[0] * SUN_DISTANCE_M,
      SUN_DIR[1] * SUN_DISTANCE_M,
      SUN_DIR[2] * SUN_DISTANCE_M,
    ],
  },
  fill: { color: '#f2dcc4', intensity: 1.22, position: [70, 55, 60] },
  rim: { color: '#ffd2a8', intensity: 1.4, position: [-45, 38, -80] },
};

export function runLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, RUN_LIGHT);
}
