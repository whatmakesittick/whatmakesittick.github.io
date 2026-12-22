import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

export const FPV_LIGHT: Readonly<Record<LightName, LightSetting>> = {
  key: { color: '#dfe7f0', intensity: 2.2, position: [-180, 420, -560] },
  fill: { color: '#b7c4d4', intensity: 0.95, position: [320, 520, 420] },
  rim: { color: '#cdd7e4', intensity: 0.6, position: [260, 140, 640] },
};

export function fpvLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, FPV_LIGHT);
}
