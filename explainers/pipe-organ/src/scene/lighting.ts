import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightAim } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';

const LIGHT_DISTANCE = 12;

const KEY_DIRECTION = [-0.65, 0.7, 0.75] as const;
const FILL_DIRECTION = [0.85, 0.25, 0.6] as const;
const RIM_DIRECTION = [0.55, 0.75, -0.7] as const;

const SCHEME_LIGHTS: Readonly<Record<Scheme, Readonly<Record<LightName, LightAim>>>> = {
  dark: {
    key: { color: '#ffdfb4', intensity: 2.9, direction: KEY_DIRECTION },
    fill: { color: '#b9c9e6', intensity: 0.75, direction: FILL_DIRECTION },
    rim: { color: '#dce8ff', intensity: 2.2, direction: RIM_DIRECTION },
  },
  light: {
    key: { color: '#ffecd2', intensity: 2.8, direction: KEY_DIRECTION },
    fill: { color: '#dfe8f6', intensity: 1.2, direction: FILL_DIRECTION },
    rim: { color: '#ffffff', intensity: 1.3, direction: RIM_DIRECTION },
  },
};

export function pipeOrganLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(lighting, SCHEME_LIGHTS[activeScheme()], LIGHT_DISTANCE);
}
