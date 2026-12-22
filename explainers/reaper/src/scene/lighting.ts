import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

export const REAPER_LIGHT: Readonly<Record<LightName, LightSetting>> = {
  key: { color: '#ffc08a', intensity: 3, position: [380, 300, -900] },
  fill: { color: '#8ea8ff', intensity: 0.9, position: [-250, 900, 450] },
  rim: { color: '#e3ad86', intensity: 1.7, position: [-250, -420, 700] },
};

export function reaperLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, REAPER_LIGHT);
}
