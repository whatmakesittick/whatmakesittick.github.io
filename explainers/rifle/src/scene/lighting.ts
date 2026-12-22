import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const RIFLE_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#ffe6c7', intensity: 3, position: [320, 420, 520] },
  fill: { color: '#a9c8ff', intensity: 0.8, position: [-460, 80, 280] },
  rim: { color: '#d6e6ff', intensity: 3.2, position: [-120, 380, -460] },
};

export function rifleLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, RIFLE_LIGHT);
}
