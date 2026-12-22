import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const SWIM_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#f4f8ff', intensity: 2.1, position: [25, 120, 35] },
  fill: { color: '#ffdcb8', intensity: 0.9, position: [60, -50, 90] },
  rim: { color: '#a8d3ff', intensity: 2.5, position: [-70, 45, -100] },
};

export function swimLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, SWIM_LIGHT);
}
