import type { DirectionalLight } from 'three';
import type { Lighting } from '@core/scene/lighting';

interface LightSetting {
  readonly color: string;
  readonly intensity: number;
  readonly position: readonly [number, number, number];
}

type LightName = 'key' | 'fill' | 'rim';

const WHALE_LIGHT: Record<LightName, LightSetting> = {
  key: { color: '#e4f1ff', intensity: 1.8, position: [30, 120, -50] },
  fill: { color: '#2f6f9e', intensity: 0.7, position: [-40, -60, 70] },
  rim: { color: '#9fd0ff', intensity: 1.6, position: [-80, 40, 90] },
};

function apply(light: DirectionalLight, setting: LightSetting): () => void {
  const color = light.color.clone();
  const intensity = light.intensity;
  const position = light.position.clone();
  light.color.set(setting.color);
  light.intensity = setting.intensity;
  light.position.fromArray(setting.position);
  return () => {
    light.color.copy(color);
    light.intensity = intensity;
    light.position.copy(position);
  };
}

export function spermWhaleLight(lighting: Pick<Lighting, LightName>): () => void {
  const restorers = (Object.keys(WHALE_LIGHT) as LightName[]).map((name) =>
    apply(lighting[name], WHALE_LIGHT[name]),
  );
  return () => restorers.forEach((restore) => restore());
}
