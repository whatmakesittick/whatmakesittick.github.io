import { DirectionalLight, HemisphereLight, PointLight } from 'three';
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
const SUN_POSITION: Point = [40, 70, 60];
const SKY_GROUND = '#77797a';
const SKY_LAMP_COLOR = '#c9d6e4';

const DAYLIGHT: Readonly<Record<Scheme, Daylight>> = {
  dark: { sun: 1.2, sky: 0.9, fall: 1400 },
  light: { sun: 1.2, sky: 0.8, fall: 1100 },
};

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
  const sun = new DirectionalLight(THEME.daylight, 0);
  sun.name = 'daylight';
  sun.position.set(...SUN_POSITION);
  const sky = new HemisphereLight(THEME.sky, SKY_GROUND, 0);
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
      const { daylight, faceCheck, pressure, distance } = state.run;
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
