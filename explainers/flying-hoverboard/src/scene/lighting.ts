import { HemisphereLight } from 'three';
import type { DirectionalLight } from 'three';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { Lighting } from '@core/scene/lighting';
import { SCHEME_COLORS, SUN_POSITIONS, sunDirection } from '../theme';
import type { Point } from '../ids';

type LightName = 'key' | 'fill' | 'rim';

interface LightSetting {
  color: string;
  intensity: number;
  direction: Point;
}

interface SchemeLight {
  lights: Readonly<Record<LightName, LightSetting>>;
  hemisphere: { sky: string; ground: string; intensity: number };
}

const LIGHT_DISTANCE = 120;
const LIGHT_NAMES: readonly LightName[] = ['key', 'fill', 'rim'];

const SCHEME_LIGHT: Readonly<Record<Scheme, SchemeLight>> = {
  dark: {
    lights: {
      key: {
        color: SCHEME_COLORS.dark.sun,
        intensity: 1.1,
        direction: sunDirection(SUN_POSITIONS.dark),
      },
      fill: { color: '#c9d7ef', intensity: 1.0, direction: [0.25, 1, 0.45] },
      rim: { color: '#d2def7', intensity: 2.4, direction: [-0.5, 0.45, -0.9] },
    },
    hemisphere: { sky: '#8ea7cf', ground: '#26323c', intensity: 1.5 },
  },
  light: {
    lights: {
      key: {
        color: SCHEME_COLORS.light.sun,
        intensity: 2.1,
        direction: sunDirection(SUN_POSITIONS.light),
      },
      fill: { color: '#e6edf3', intensity: 0.6, direction: [0.4, 1, 0.5] },
      rim: { color: '#dfe7ef', intensity: 0.7, direction: [-0.6, 0.5, -0.8] },
    },
    hemisphere: { sky: '#e8eef3', ground: '#7d8078', intensity: 1.2 },
  },
};

function apply(light: DirectionalLight, { color, intensity, direction }: LightSetting) {
  const saved = { color: light.color.clone(), intensity: light.intensity };
  const position = light.position.clone();
  const length = Math.hypot(...direction);
  light.color.set(color);
  light.intensity = intensity;
  light.position.set(...direction).multiplyScalar(LIGHT_DISTANCE / length);
  return () => {
    light.color.copy(saved.color);
    light.intensity = saved.intensity;
    light.position.copy(position);
  };
}

export function flyingHoverboardLight(lighting: Pick<Lighting, LightName>): () => void {
  const look = SCHEME_LIGHT[activeScheme()];
  const restorers = LIGHT_NAMES.map((name) => apply(lighting[name], look.lights[name]));
  const { sky, ground, intensity } = look.hemisphere;
  const hemisphere = new HemisphereLight(sky, ground, intensity);
  lighting.key.parent?.add(hemisphere);
  return () => {
    restorers.forEach((restore) => restore());
    hemisphere.removeFromParent();
    hemisphere.dispose();
  };
}
