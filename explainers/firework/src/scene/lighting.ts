import { Vector3 } from 'three';
import type { DirectionalLight, Scene } from 'three';
import { applyLights } from '@core/scene/lighting';
import type { Lighting, LightName, LightSetting } from '@core/scene/lighting';
import { SKY } from '../model/geometry';
import { setOf } from '../model/shots';
import type { CameraView, Point } from '../ids';

export interface FireworkLight {
  show(view: CameraView): void;
  restore(): void;
}

interface Mood {
  readonly key: number;
  readonly fill: number;
  readonly rim: number;
  readonly environment: number;
}

const DIRECTIONS: Readonly<Record<LightName, Point>> = {
  key: [-0.5, 0.62, 0.6],
  fill: [0.8, 0.12, 0.58],
  rim: [-0.62, 0.4, -0.68],
};

export const KEY_DIRECTION = new Vector3(...DIRECTIONS.key).normalize();

const COLORS: Readonly<Record<LightName, string>> = {
  key: '#ffe3bf',
  fill: '#b9c6da',
  rim: '#a9bfe0',
};

const CLOSE: Mood = { key: 3.4, fill: 0.4, rim: 1.9, environment: 0.38 };
const NIGHT: Mood = { key: 1.9, fill: 0.25, rim: 1.5, environment: 0.2 };
const RIDE: Mood = { key: 1.15, fill: 0.2, rim: 1.5, environment: 0.14 };

function moodOf(view: CameraView): Mood {
  if (view === 'ride') return RIDE;
  return setOf(view) === 'sky' ? NIGHT : CLOSE;
}

function settingOf(name: LightName): LightSetting {
  const position = new Vector3(...DIRECTIONS[name]).setLength(SKY.dome).toArray();
  return { color: COLORS[name], intensity: CLOSE[name], position };
}

export function fireworkLight(lighting: Pick<Lighting, LightName>, scene: Scene): FireworkLight {
  const lights: Readonly<Record<LightName, DirectionalLight>> = lighting;
  const { environmentIntensity } = scene;
  const restoreLights = applyLights(lights, {
    key: settingOf('key'),
    fill: settingOf('fill'),
    rim: settingOf('rim'),
  });
  return {
    show(view) {
      const { key, fill, rim, environment } = moodOf(view);
      lights.key.intensity = key;
      lights.fill.intensity = fill;
      lights.rim.intensity = rim;
      scene.environmentIntensity = environment;
    },
    restore() {
      restoreLights();
      scene.environmentIntensity = environmentIntensity;
    },
  };
}
