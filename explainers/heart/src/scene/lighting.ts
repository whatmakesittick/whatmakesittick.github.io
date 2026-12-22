import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const HEART_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#fff0e0', intensity: 2.6, position: [-70, 110, 110] },
  fill: { color: '#b4ccff', intensity: 0.8, position: [110, 10, 60] },
  rim: { color: '#ffd9d0', intensity: 2, position: [30, 60, -140] },
};

export function heartLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, HEART_LIGHT);
}
