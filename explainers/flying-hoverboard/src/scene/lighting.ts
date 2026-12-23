import { HemisphereLight } from 'three';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightAim } from '@core/scene/lighting';
import { SCHEME_COLORS, SUN_POSITIONS, directionOf } from '../theme';

interface SchemeLight {
  lights: Readonly<Record<LightName, LightAim>>;
  hemisphere: { sky: string; ground: string; intensity: number };
}

const LIGHT_DISTANCE = 120;
const SCHEME_LIGHT: Readonly<Record<Scheme, SchemeLight>> = {
  dark: {
    lights: {
      key: {
        color: SCHEME_COLORS.dark.sun,
        intensity: 1.1,
        direction: directionOf(SUN_POSITIONS.dark),
      },
      fill: { color: '#c9d7ef', intensity: 1.0, direction: [0.25, 1, 0.45] },
      rim: { color: '#e6dcd2', intensity: 2.4, direction: [0.75, 0.4, -0.5] },
    },
    hemisphere: { sky: '#8ea7cf', ground: '#26323c', intensity: 1.5 },
  },
  light: {
    lights: {
      key: {
        color: SCHEME_COLORS.light.sun,
        intensity: 2.1,
        direction: directionOf(SUN_POSITIONS.light),
      },
      fill: { color: '#e6edf3', intensity: 0.6, direction: [0.4, 1, 0.5] },
      rim: { color: '#dfe7ef', intensity: 0.9, direction: [0.75, 0.4, -0.5] },
    },
    hemisphere: { sky: '#e8eef3', ground: '#7d8078', intensity: 1.2 },
  },
};

export function flyingHoverboardLight(lighting: Pick<Lighting, LightName>): () => void {
  const look = SCHEME_LIGHT[activeScheme()];
  const restore = aimLights(lighting, look.lights, LIGHT_DISTANCE);
  const { sky, ground, intensity } = look.hemisphere;
  const hemisphere = new HemisphereLight(sky, ground, intensity);
  lighting.key.parent?.add(hemisphere);
  return () => {
    restore();
    hemisphere.removeFromParent();
    hemisphere.dispose();
  };
}
