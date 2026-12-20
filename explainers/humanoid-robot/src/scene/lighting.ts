import type { DirectionalLight } from 'three';
import type { Lighting } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { Point } from '../ids';

type LightName = 'key' | 'fill' | 'rim';

interface LightSetting {
  readonly color: string;
  readonly intensity: number;
  readonly direction: Point;
}

const LIGHT_NAMES: readonly LightName[] = ['key', 'fill', 'rim'];
const LIGHT_DISTANCE = 1000;
const KEY_DIRECTION: Point = [0.35, 1, 0.55];
const LOW_KEY_DIRECTION: Point = [0.45, 0.75, 0.7];
const FILL_DIRECTION: Point = [-0.9, 0.3, 0.35];
const RIM_DIRECTION: Point = [-0.25, 0.65, -1];

export const HALL_LOOKS: Readonly<Record<Scheme, Record<LightName, LightSetting>>> = {
  dark: {
    key: { color: '#ffe4c4', intensity: 2.6, direction: KEY_DIRECTION },
    fill: { color: '#9db3d9', intensity: 0.45, direction: FILL_DIRECTION },
    rim: { color: '#d6e4ff', intensity: 1.9, direction: RIM_DIRECTION },
  },
  light: {
    key: { color: '#fff1e0', intensity: 2.6, direction: LOW_KEY_DIRECTION },
    fill: { color: '#e3eaf5', intensity: 0.55, direction: FILL_DIRECTION },
    rim: { color: '#d6e4ff', intensity: 1.5, direction: RIM_DIRECTION },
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

export function humanoidRobotLight(lighting: Pick<Lighting, LightName>): () => void {
  const look = HALL_LOOKS[activeScheme()];
  const restorers = LIGHT_NAMES.map((name) => apply(lighting[name], look[name]));
  return () => restorers.forEach((restore) => restore());
}
