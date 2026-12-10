import type { DirectionalLight } from 'three';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { Lighting } from '@core/scene/lighting';

type LightName = 'key' | 'fill' | 'rim';

interface LightSetting {
  readonly color: string;
  readonly intensity: number;
  readonly direction: readonly [number, number, number];
}

const LIGHT_NAMES: readonly LightName[] = ['key', 'fill', 'rim'];
const LIGHT_DISTANCE = 10;

const KEY_DIRECTION = [-0.55, 0.85, 0.45] as const;
const FILL_DIRECTION = [0.8, 0.35, 0.55] as const;
const RIM_DIRECTION = [0.3, 0.6, -0.8] as const;

const SCHEME_LIGHTS: Readonly<Record<Scheme, Readonly<Record<LightName, LightSetting>>>> = {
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

function apply(light: DirectionalLight, setting: LightSetting): () => void {
  const color = light.color.clone();
  const intensity = light.intensity;
  const position = light.position.clone();
  light.color.set(setting.color);
  light.intensity = setting.intensity;
  light.position.set(...setting.direction).setLength(LIGHT_DISTANCE);
  return () => {
    light.color.copy(color);
    light.intensity = intensity;
    light.position.copy(position);
  };
}

export function coffeeMakersLight(lighting: Pick<Lighting, LightName>): () => void {
  const restorers = LIGHT_NAMES.map((name) => apply(lighting[name], COFFEE_LIGHTS[name]));
  return () => restorers.forEach((restore) => restore());
}
