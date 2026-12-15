import type { DirectionalLight } from 'three';
import type { Lighting } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { Point } from '../ids';
import { SCHEME_COLORS, SUN_POSITIONS, sunDirection } from '../theme';

type LightName = 'key' | 'fill' | 'rim';

interface LightSetting {
  readonly color: string;
  readonly intensity: number;
  readonly direction: Point;
}

const LIGHT_NAMES: readonly LightName[] = ['key', 'fill', 'rim'];
const LIGHT_DISTANCE = 1000;

function opposite([x, , z]: Point, lift: number): Point {
  return [-x, lift, -z];
}

interface SchemeLook {
  readonly key: number;
  readonly fill: Omit<LightSetting, 'direction'>;
  readonly rim: Omit<LightSetting, 'direction'>;
}

const FILL_LIFT = 1.6;
const RIM_LIFT = 0.35;

const LOOKS: Readonly<Record<Scheme, SchemeLook>> = {
  dark: {
    key: 3.2,
    fill: { color: '#9db8e8', intensity: 1.1 },
    rim: { color: '#c4d8ff', intensity: 1.4 },
  },
  light: {
    key: 3.0,
    fill: { color: '#d4e3f5', intensity: 0.9 },
    rim: { color: '#eef4ff', intensity: 0.6 },
  },
};

function schemeLights(scheme: Scheme): Readonly<Record<LightName, LightSetting>> {
  const sun = sunDirection(SUN_POSITIONS[scheme]);
  const look = LOOKS[scheme];
  return {
    key: { color: SCHEME_COLORS[scheme].sun, intensity: look.key, direction: sun },
    fill: { ...look.fill, direction: opposite(sun, FILL_LIFT) },
    rim: { ...look.rim, direction: opposite(sun, RIM_LIFT) },
  };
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

export function starshipCatchLight(lighting: Pick<Lighting, LightName>): () => void {
  const settings = schemeLights(activeScheme());
  const restorers = LIGHT_NAMES.map((name) => apply(lighting[name], settings[name]));
  return () => restorers.forEach((restore) => restore());
}
