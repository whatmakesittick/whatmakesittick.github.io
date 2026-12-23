import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const CELL_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#fff2e2', intensity: 2.5, position: [70, 110, 90] },
  fill: { color: '#a9c4ff', intensity: 0.9, position: [-90, 20, 50] },
  rim: { color: '#8fb8ff', intensity: 1.9, position: [-40, 70, -120] },
};

export function cellLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, CELL_LIGHT);
}
