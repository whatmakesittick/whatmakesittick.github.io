import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightAim } from '@core/scene/lighting';
import { THEME } from '../theme';

const LIGHT_DISTANCE = 30;

export const LIGHT_RIG: Readonly<Record<LightName, LightAim>> = {
  key: { color: THEME.keyLight, intensity: 2.6, direction: [-0.25, 0.9, 0.35] },
  fill: { color: THEME.fillLight, intensity: 0.45, direction: [0.8, 0.3, 0.5] },
  rim: { color: '#ffcf96', intensity: 1.5, direction: [-0.2, 0.5, -0.85] },
};

export function euvLithographyLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(lighting, LIGHT_RIG, LIGHT_DISTANCE);
}
