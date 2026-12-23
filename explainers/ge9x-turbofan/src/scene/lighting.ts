import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';

type Triple = readonly [number, number, number];

const POSITIONS: Readonly<Record<LightName, Triple>> = {
  key: [-55, 85, 60],
  fill: [70, 20, 55],
  rim: [80, 45, -70],
};

const TONES: Readonly<Record<Scheme, Record<LightName, Omit<LightSetting, 'position'>>>> = {
  dark: {
    key: { color: '#fff0dc', intensity: 2.7 },
    fill: { color: '#a9bfe0', intensity: 0.6 },
    rim: { color: '#b9d4ff', intensity: 2.4 },
  },
  light: {
    key: { color: '#fff3e4', intensity: 2.5 },
    fill: { color: '#dfe7f3', intensity: 0.9 },
    rim: { color: '#c6daf7', intensity: 1.3 },
  },
};

export function ge9xLightSettings(scheme: Scheme): Readonly<Record<LightName, LightSetting>> {
  const tones = TONES[scheme];
  return {
    key: { ...tones.key, position: POSITIONS.key },
    fill: { ...tones.fill, position: POSITIONS.fill },
    rim: { ...tones.rim, position: POSITIONS.rim },
  };
}

export function ge9xLight(
  lighting: Pick<Lighting, LightName>,
  scheme: Scheme = activeScheme(),
): () => void {
  return applyLights(lighting, ge9xLightSettings(scheme));
}
