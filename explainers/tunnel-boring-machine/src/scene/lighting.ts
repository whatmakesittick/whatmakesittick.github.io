import type { DirectionalLight } from 'three';
import type { Lighting } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { AssemblyState, Point } from '../ids';

type LightName = 'key' | 'fill' | 'rim';

interface LightSetting {
  readonly color: string;
  readonly intensity: number;
  readonly direction: Point;
}

const LIGHT_NAMES: readonly LightName[] = ['key', 'fill', 'rim'];
const LIGHT_DISTANCE = 1000;
const OPEN_SKY_SHARE = 0.2;
const KEY_DIRECTION: Point = [0.6, 0.8, 0.6];
const FILL_DIRECTION: Point = [0.6, 0.1, -0.8];
const RIM_DIRECTION: Point = [-0.5, 0.6, -0.6];

export const UNDERGROUND_LOOKS: Readonly<Record<Scheme, Record<LightName, LightSetting>>> = {
  dark: {
    key: { color: '#d3dbe5', intensity: 0.85, direction: KEY_DIRECTION },
    fill: { color: '#8a9ab0', intensity: 0.35, direction: FILL_DIRECTION },
    rim: { color: '#ffd2a0', intensity: 0.4, direction: RIM_DIRECTION },
  },
  light: {
    key: { color: '#eef3f8', intensity: 2, direction: KEY_DIRECTION },
    fill: { color: '#d3dce6', intensity: 0.9, direction: FILL_DIRECTION },
    rim: { color: '#ffe6c8', intensity: 0.6, direction: RIM_DIRECTION },
  },
};

export interface TunnelLight {
  follow(state: Pick<AssemblyState, 'cut'>): void;
  restore(): void;
}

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

export function tunnelBoringMachineLight(lighting: Pick<Lighting, LightName>): TunnelLight {
  const look = UNDERGROUND_LOOKS[activeScheme()];
  const restorers = LIGHT_NAMES.map((name) => apply(lighting[name], look[name]));
  return {
    follow({ cut }) {
      const share = cut === 'none' ? OPEN_SKY_SHARE : 1;
      LIGHT_NAMES.forEach((name) => (lighting[name].intensity = look[name].intensity * share));
    },
    restore() {
      restorers.forEach((restore) => restore());
    },
  };
}
