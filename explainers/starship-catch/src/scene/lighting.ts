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

function schemeLights(scheme: Scheme): Readonly<Record<LightName, LightSetting>> {
  const sun = sunDirection(SUN_POSITIONS[scheme]);
  const tone = SCHEME_COLORS[scheme];
  const dark = scheme === 'dark';
  return {
    key: { color: tone.sun, intensity: dark ? 3.2 : 3.0, direction: sun },
    fill: { color: tone.skyZenith, intensity: dark ? 0.35 : 0.6, direction: opposite(sun, 0.8) },
    rim: { color: tone.skyHorizon, intensity: dark ? 0.9 : 0.5, direction: opposite(sun, 0.25) },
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
