import { DirectionalLight, HemisphereLight, PointLight, Vector3 } from 'three';
import type { Steps } from '@core/scene/pacing';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { AssemblyState, FaceState, Point } from '../../../ids';
import { FACE_CHECK_SPOT, SHAFT, SHAFT_GROUND_Y } from '../../../model/layout';
import { THEME } from '../../../theme';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit } from '../context';

interface Lamp {
  readonly position: Point;
  readonly intensity: number;
  readonly range: number;
  readonly color: string;
}

interface Daylight {
  readonly sun: number;
  readonly sky: number;
  readonly fall: number;
  readonly sunColor: string;
  readonly skyColor: string;
  readonly groundColor: string;
  readonly direction: Point;
}

const LAMP_DECAY = 2;
const HANDOVER = 0.5;
const warm = (position: Point, intensity: number, range: number): Lamp => ({
  position,
  intensity,
  range,
  color: THEME.lampWarm,
});
const SHIELD_LAMP = warm([2.5, 4, -10], 70, 26);
const BRIDGE_LAMP = warm([2, 1, -30], 60, 24);
const FACE_LAMP = warm([3.5, -2, 3.5], 60, 22);
const CHAMBER_LAMP = warm([0, 2.5, -2.7], 10, 9);
const [SPOT_X, SPOT_Y, SPOT_Z] = FACE_CHECK_SPOT.position;
const WORKER_LAMP = warm([SPOT_X, SPOT_Y + 1.6, SPOT_Z + 0.4], 14, 7);
const DRAINED: ReadonlySet<FaceState> = new Set(['released', 'open']);
const SKY_LAMP_HEIGHT = 20;
const SUN_DISTANCE = 100;
const SKY_LAMP_COLOR = '#c9d6e4';

const DAYLIGHT: Readonly<Record<Scheme, Daylight>> = {
  dark: {
    sun: 2.4,
    sky: 2.2,
    fall: 1400,
    sunColor: '#ffdcb6',
    skyColor: '#a9bedc',
    groundColor: '#6e6256',
    direction: [0.268, 0.5, 0.824],
  },
  light: {
    sun: 3,
    sky: 0.7,
    fall: 1100,
    sunColor: '#fff4e4',
    skyColor: '#c4d8ee',
    groundColor: '#8f8a80',
    direction: [0.308, 0.788, 0.533],
  },
};

export const SUN_DIRECTION = new Vector3(...DAYLIGHT[activeScheme()].direction).normalize();

function skyLamp(distance: number, intensity: number): Lamp {
  return {
    position: [0, SHAFT_GROUND_Y + SKY_LAMP_HEIGHT, distance + SHAFT.length / 2],
    intensity,
    range: 0,
    color: SKY_LAMP_COLOR,
  };
}

function setLamp(light: PointLight, lamp: Lamp, share = 1): void {
  light.position.set(...lamp.position);
  light.intensity = lamp.intensity * share;
  light.distance = lamp.range;
  light.color.set(lamp.color);
}

function lampLight(lamp: Lamp, name: string): PointLight {
  const light = new PointLight(lamp.color, lamp.intensity, lamp.range, LAMP_DECAY);
  light.name = name;
  setLamp(light, lamp);
  return light;
}

export function* buildLights(_context: PartContext): Steps<SceneUnit> {
  yield;
  const look = DAYLIGHT[activeScheme()];
  const sun = new DirectionalLight(look.sunColor, 0);
  sun.name = 'daylight';
  sun.position.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE);
  const sky = new HemisphereLight(look.skyColor, look.groundColor, 0);
  sky.name = 'sky';
  const shield = lampLight(SHIELD_LAMP, 'shieldLamp');
  const bridge = lampLight(BRIDGE_LAMP, 'bridgeLamp');
  const front = lampLight(FACE_LAMP, 'frontLamp');
  const lights = [sun, sky, shield, bridge, front];
  const root = namedGroup('lights', ...lights, sun.target);
  return {
    root,
    anchors: new Map(),
    setState(state: AssemblyState) {
      const { faceCheck, pressure, distance } = state.run;
      const daylight = state.cut === 'none' ? 1 : state.run.daylight;
      sun.intensity = look.sun * daylight;
      sky.intensity = look.sky * daylight;
      setLamp(shield, faceCheck ? WORKER_LAMP : SHIELD_LAMP);
      setLamp(front, DRAINED.has(pressure.state) ? CHAMBER_LAMP : FACE_LAMP);
      const lit = daylight >= HANDOVER;
      const share = Math.abs(daylight - HANDOVER) / HANDOVER;
      setLamp(bridge, lit ? skyLamp(distance, look.fall) : BRIDGE_LAMP, share);
    },
    dispose() {
      lights.forEach((light) => light.dispose());
    },
  };
}
