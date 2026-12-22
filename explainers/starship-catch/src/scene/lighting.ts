import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightAim } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { Point } from '../ids';
import { SCHEME_COLORS, SUN_POSITIONS, sunDirection } from '../theme';

const LIGHT_DISTANCE = 1000;

function opposite([x, , z]: Point, lift: number): Point {
  return [-x, lift, -z];
}

interface SchemeLook {
  readonly key: number;
  readonly fill: Omit<LightAim, 'direction'>;
  readonly rim: Omit<LightAim, 'direction'>;
}

const FILL_LIFT = 1.6;
const RIM_LIFT = 0.15;

const LOOKS: Readonly<Record<Scheme, SchemeLook>> = {
  dark: {
    key: 2.8,
    fill: { color: '#86a6d8', intensity: 0.18 },
    rim: { color: '#b0c8f0', intensity: 0.7 },
  },
  light: {
    key: 2.3,
    fill: { color: '#c9dcf4', intensity: 0.25 },
    rim: { color: '#eef4ff', intensity: 0.5 },
  },
};

function schemeLights(scheme: Scheme): Readonly<Record<LightName, LightAim>> {
  const sun = sunDirection(SUN_POSITIONS[scheme]);
  const look = LOOKS[scheme];
  return {
    key: { color: SCHEME_COLORS[scheme].sun, intensity: look.key, direction: sun },
    fill: { ...look.fill, direction: opposite(sun, FILL_LIFT) },
    rim: { ...look.rim, direction: opposite(sun, RIM_LIFT) },
  };
}

export function starshipCatchLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(lighting, schemeLights(activeScheme()), LIGHT_DISTANCE);
}
