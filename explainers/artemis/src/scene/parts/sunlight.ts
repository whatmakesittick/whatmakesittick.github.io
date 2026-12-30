import { DirectionalLight } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { AssemblyState, Point } from '../../ids';
import { PIPE } from '../../model/scale';
import { scaled, sum } from '../../model/vectors';
import type { Air } from './air';

const MAP_SIZE = 2048;
const DISTANCE = 300;
const REACH = { pad: 78, climb: 62, space: 13, chutes: 60, fitting: 1.7 } as const;
const CENTRE: Point = [0, 0, 0];
const MOON = { tone: '#9dbcff', power: 1.9, outshone: 0.02 } as const;
const BIAS = { normal: 0.6, depth: -0.0004 } as const;

function reachAt({ unit, run, view }: AssemblyState): number {
  if (view === 'whole') return REACH.climb;
  if (view === 'fitting') return REACH.fitting;
  if (run.kind === 'kept') return unit < 17 ? REACH.pad : REACH.climb;
  const off = smoothstep(unit, 16, 18);
  const free = smoothstep(unit, 45, 50);
  const hung = smoothstep(unit, 93, 94);
  return lerp(lerp(lerp(REACH.pad, REACH.climb, off), REACH.space, free), REACH.chutes, hung);
}

export interface Sunlight {
  readonly light: DirectionalLight;
  setState(state: AssemblyState): void;
}

export function buildSunlight(air: Air): Sunlight {
  const light = new DirectionalLight('#ffffff', 1);
  light.castShadow = true;
  light.shadow.mapSize.set(MAP_SIZE, MAP_SIZE);
  light.shadow.bias = BIAS.depth;
  return {
    light,
    setState(state) {
      const reach = reachAt(state);
      const { camera } = light.shadow;
      camera.left = -reach;
      camera.right = reach;
      camera.top = reach;
      camera.bottom = -reach;
      camera.near = 1;
      camera.far = 2 * DISTANCE;
      camera.updateProjectionMatrix();
      light.shadow.normalBias = (BIAS.normal * reach) / REACH.pad;
      const { uSunTone, uMoonShine } = air.uniforms;
      const { r, g, b } = uSunTone.value;
      const day = smoothstep(Math.max(r, g, b), 0, MOON.outshone);
      const shine = MOON.power * uMoonShine.value * air.moonSeen;
      const byMoon = day === 0 && shine > 0;
      if (byMoon) light.color.set(MOON.tone).multiplyScalar(shine);
      else light.color.setRGB(r, g, b);
      const from = scaled(byMoon ? state.sky.moon : state.sky.sun, DISTANCE);
      const at = state.view === 'fitting' ? PIPE.at : CENTRE;
      light.position.set(...sum(from, at));
      light.target.position.set(...at);
    },
  };
}
