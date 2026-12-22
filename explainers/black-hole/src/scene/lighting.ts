import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const BLACK_HOLE_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#cfe0ff', intensity: 2.2, position: [30, -40, 50] },
  fill: { color: '#9fb6ff', intensity: 0.35, position: [-60, 30, 20] },
  rim: { color: '#ffb066', intensity: 1.8, position: [20, -10, -70] },
};

export function blackHoleLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, BLACK_HOLE_LIGHT);
}
