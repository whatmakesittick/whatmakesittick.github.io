import type { DirectionalLight } from 'three';
import type { Lighting } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';

type LightName = 'key' | 'fill' | 'rim';

interface LightSetting {
  readonly color: string;
  readonly intensity: number;
  readonly direction: readonly [number, number, number];
}

const LIGHT_NAMES: readonly LightName[] = ['key', 'fill', 'rim'];
const LIGHT_DISTANCE = 12;

const KEY_DIRECTION = [-0.65, 0.7, 0.75] as const;
const FILL_DIRECTION = [0.85, 0.25, 0.6] as const;
const RIM_DIRECTION = [0.55, 0.75, -0.7] as const;

const SCHEME_LIGHTS: Readonly<Record<Scheme, Readonly<Record<LightName, LightSetting>>>> = {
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

export function pipeOrganLight(lighting: Pick<Lighting, LightName>): () => void {
  const settings = SCHEME_LIGHTS[activeScheme()];
  const restorers = LIGHT_NAMES.map((name) => apply(lighting[name], settings[name]));
  return () => restorers.forEach((restore) => restore());
}
