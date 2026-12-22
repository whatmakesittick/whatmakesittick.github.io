import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightAim } from '@core/scene/lighting';

const LIGHT_DISTANCE = 10;

const KEY_DIRECTION = [-0.55, 0.85, 0.45] as const;
const FILL_DIRECTION = [0.8, 0.35, 0.55] as const;
const RIM_DIRECTION = [0.3, 0.6, -0.8] as const;

const SCHEME_LIGHTS: Readonly<Record<Scheme, Readonly<Record<LightName, LightAim>>>> = {
  dark: {
    key: { color: '#ffe6c7', intensity: 3.1, direction: KEY_DIRECTION },
    fill: { color: '#bccde8', intensity: 0.6, direction: FILL_DIRECTION },
    rim: { color: '#e3ebf8', intensity: 1.7, direction: RIM_DIRECTION },
  },
  light: {
    key: { color: '#fff0de', intensity: 3.2, direction: KEY_DIRECTION },
    fill: { color: '#dfe8f6', intensity: 1.3, direction: FILL_DIRECTION },
    rim: { color: '#ffffff', intensity: 1.1, direction: RIM_DIRECTION },
  },
};

export const COFFEE_LIGHTS = SCHEME_LIGHTS[activeScheme()];

export function coffeeMakersLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(lighting, COFFEE_LIGHTS, LIGHT_DISTANCE);
}
