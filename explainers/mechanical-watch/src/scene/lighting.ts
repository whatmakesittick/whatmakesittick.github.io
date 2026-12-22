import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';

const BENCH_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#fff1dc', intensity: 3.2, position: [-70, 110, 150] },
  fill: { color: '#eef2ff', intensity: 1.4, position: [40, 60, -140] },
  rim: { color: '#a9c8ff', intensity: 1.3, position: [150, 70, -30] },
};

export function benchLight(lighting: Pick<Lighting, LightName>): () => void {
  return applyLights(lighting, BENCH_LIGHT);
}
