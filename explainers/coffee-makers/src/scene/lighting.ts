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

const KEY_DIRECTION = [-0.45, 0.8, 0.6] as const;
const FILL_DIRECTION = [0.85, 0.3, 0.45] as const;
const RIM_DIRECTION = [0.25, 0.55, -0.85] as const;

const SCHEME_LIGHTS: Readonly<Record<Scheme, Readonly<Record<LightName, LightSetting>>>> = {
  dark: {
    key: { color: '#fff0dc', intensity: 2.7, direction: KEY_DIRECTION },
    fill: { color: '#ffd2a6', intensity: 0.55, direction: FILL_DIRECTION },
    rim: { color: '#b9cff2', intensity: 1.5, direction: RIM_DIRECTION },
  },
  light: {
    key: { color: '#fff3e4', intensity: 2.4, direction: KEY_DIRECTION },
    fill: { color: '#ffe0bf', intensity: 0.85, direction: FILL_DIRECTION },
    rim: { color: '#c7d8f2', intensity: 0.9, direction: RIM_DIRECTION },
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
