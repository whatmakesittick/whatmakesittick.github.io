import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const SEA_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#fff0d8', intensity: 3.1, position: [170, 150, 50] },
  fill: { color: '#b9d4f2', intensity: 0.4, position: [-120, 40, 90] },
  rim: { color: '#a9ccff', intensity: 1.2, position: [-60, 90, -140] },
};

export function seaLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, SEA_LIGHT);
}
