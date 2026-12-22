import { Color } from 'three';
import type { DirectionalLight, Scene } from 'three';
import type { Lighting } from '@core/scene/lighting';
import type { AssemblyState, Point } from '../ids';
import { houseBackdrop, houseLight } from './parts/houseLight';
import type { HouseLight } from './parts/houseLight';
import { chamberEnvironment, isInChamber } from './partParameters';
import type { Place } from './partParameters';

type LightName = 'key' | 'fill' | 'rim';

interface LightSetting {
  readonly color: string;
  readonly direction: Point;
}

type LitState = Pick<AssemblyState, 'shot' | 'view' | 'machine'>;

export interface ReactorLight {
  follow(camera: Place, state: LitState, dim: number): void;
  restore(): void;
}

const LIGHT_NAMES: readonly LightName[] = ['key', 'fill', 'rim'];
const LIGHT_DISTANCE = 100;
const CHAMBER_ENVIRONMENT = 0.32;
const UNLIT: HouseLight = { key: 0, fill: 0, rim: 0, environment: 0 };

export const HALL_LIGHTS: Readonly<Record<LightName, LightSetting>> = {
  key: { color: '#fff1e0', direction: [0.41, 0.73, 0.55] },
  fill: { color: '#dde4f0', direction: [-0.85, 0.3, 0.43] },
  rim: { color: '#c4d6f3', direction: [-0.23, 0.51, -0.83] },
};

function apply(light: DirectionalLight, setting: LightSetting): () => void {
  const color = light.color.clone();
  const { intensity } = light;
  const position = light.position.clone();
  light.color.set(setting.color);
  light.position.set(...setting.direction).setLength(LIGHT_DISTANCE);
  return () => {
    light.color.copy(color);
    light.intensity = intensity;
    light.position.copy(position);
  };
}

export function fusionReactorLight(
  lighting: Pick<Lighting, LightName>,
  scene: Scene,
): ReactorLight {
  const { environmentIntensity, background } = scene;
  const backdrop = new Color();
  const restorers = LIGHT_NAMES.map((name) => apply(lighting[name], HALL_LIGHTS[name]));
  const shine = (light: HouseLight) => {
    LIGHT_NAMES.forEach((name) => (lighting[name].intensity = light[name]));
    scene.environmentIntensity = light.environment;
  };
  shine(houseLight(0));
  scene.background = houseBackdrop(0, backdrop);
  return {
    follow(camera, state, dim) {
      const environment = CHAMBER_ENVIRONMENT * chamberEnvironment(state);
      shine(isInChamber(camera, state) ? { ...UNLIT, environment } : houseLight(dim));
      houseBackdrop(dim, backdrop);
    },
    restore() {
      restorers.forEach((restore) => restore());
      scene.environmentIntensity = environmentIntensity;
      scene.background = background;
    },
  };
}
