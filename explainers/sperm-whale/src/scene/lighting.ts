import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const WHALE_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#e4f1ff', intensity: 1.8, position: [30, 120, -50] },
  fill: { color: '#2f6f9e', intensity: 0.7, position: [-40, -60, 70] },
  rim: { color: '#9fd0ff', intensity: 1.6, position: [-80, 40, 90] },
};

export function spermWhaleLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, WHALE_LIGHT);
}
