import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightAim } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { Point } from '../ids';

const LIGHT_DISTANCE = 1000;
const KEY_DIRECTION: Point = [0.35, 1, 0.55];
const LOW_KEY_DIRECTION: Point = [0.45, 0.75, 0.7];
const FILL_DIRECTION: Point = [-0.9, 0.3, 0.35];
const RIM_DIRECTION: Point = [-0.25, 0.65, -1];

export const HALL_LOOKS: Readonly<Record<Scheme, Record<LightName, LightAim>>> = {
  dark: {
    key: { color: '#ffe4c4', intensity: 2.6, direction: KEY_DIRECTION },
    fill: { color: '#dfe6f1', intensity: 1.7, direction: FILL_DIRECTION },
    rim: { color: '#d6e4ff', intensity: 1.9, direction: RIM_DIRECTION },
  },
  light: {
    key: { color: '#fff1e0', intensity: 2.6, direction: LOW_KEY_DIRECTION },
    fill: { color: '#e3eaf5', intensity: 0.55, direction: FILL_DIRECTION },
    rim: { color: '#d6e4ff', intensity: 1.5, direction: RIM_DIRECTION },
  },
};

export function humanoidRobotLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(lighting, HALL_LOOKS[activeScheme()], LIGHT_DISTANCE);
}
