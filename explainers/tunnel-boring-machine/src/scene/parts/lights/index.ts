import { DirectionalLight, HemisphereLight, PointLight } from 'three';
import type { Steps } from '@core/scene/pacing';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { AssemblyState, Point } from '../../../ids';
import { FACE_CHECK_SPOT } from '../../../model/layout';
import { THEME } from '../../../theme';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit } from '../context';

interface Lamp {
  readonly position: Point;
  readonly intensity: number;
  readonly range: number;
}

interface Daylight {
  readonly sun: number;
  readonly sky: number;
}

const LAMP_DECAY = 2;
const SHIELD_LAMP: Lamp = { position: [0, 4, -10], intensity: 70, range: 26 };
const BRIDGE_LAMP: Lamp = { position: [0, 1, -30], intensity: 60, range: 24 };
const BULKHEAD_LAMP: Lamp = { position: [0, 0, -6], intensity: 45, range: 14 };
const [SPOT_X, SPOT_Y, SPOT_Z] = FACE_CHECK_SPOT.position;
const WORKER_LAMP: Lamp = {
  position: [SPOT_X, SPOT_Y + 1.6, SPOT_Z + 0.4],
  intensity: 14,
  range: 7,
};
const SUN_POSITION: Point = [30, 100, 45];
const SKY_GROUND = '#6f6a62';

const DAYLIGHT: Readonly<Record<Scheme, Daylight>> = {
  dark: { sun: 1.7, sky: 1.3 },
  light: { sun: 1.6, sky: 1.1 },
};

function lampLight(lamp: Lamp, name: string): PointLight {
  const light = new PointLight(THEME.lampWarm, lamp.intensity, lamp.range, LAMP_DECAY);
  light.name = name;
  setLamp(light, lamp);
  return light;
}

function setLamp(light: PointLight, lamp: Lamp): void {
  light.position.set(...lamp.position);
  light.intensity = lamp.intensity;
  light.distance = lamp.range;
}

export function* buildLights(_context: PartContext): Steps<SceneUnit> {
  yield;
  const look = DAYLIGHT[activeScheme()];
  const sun = new DirectionalLight(THEME.daylight, 0);
  sun.name = 'daylight';
  sun.position.set(...SUN_POSITION);
  const sky = new HemisphereLight(THEME.sky, SKY_GROUND, 0);
  sky.name = 'sky';
  const shield = lampLight(SHIELD_LAMP, 'shieldLamp');
  const bridge = lampLight(BRIDGE_LAMP, 'bridgeLamp');
  const bulkhead = lampLight(BULKHEAD_LAMP, 'bulkheadLamp');
  const lights = [sun, sky, shield, bridge, bulkhead];
  const root = namedGroup('lights', ...lights, sun.target);
  return {
    root,
    anchors: new Map(),
    setState(state: AssemblyState) {
      const { daylight, faceCheck } = state.run;
      sun.intensity = look.sun * daylight;
      sky.intensity = look.sky * daylight;
      setLamp(shield, faceCheck ? WORKER_LAMP : SHIELD_LAMP);
    },
    dispose() {
      lights.forEach((light) => light.dispose());
    },
  };
}
