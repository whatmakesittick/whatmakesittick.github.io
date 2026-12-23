import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const RAPTOR_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#ffe7cc', intensity: 3, position: [160, 220, 260] },
  fill: { color: '#9fbcff', intensity: 0.9, position: [-260, 40, 120] },
  rim: { color: '#cfe0ff', intensity: 3.4, position: [-120, 140, -300] },
};

export function raptorLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, RAPTOR_LIGHT);
}
