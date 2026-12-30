import { CylinderGeometry, Mesh, PointLight, Vector3, Vector4 } from 'three';
import type { Group } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { LAYERS } from '../constants';
import { axisPoint } from '../pose';
import { PLUME_FRAGMENT, PLUME_VERTEX } from '../shaders/plumeShader';
import { COVERING, level, shaded, unpicked, vector } from './context';
import type { PartContext, SceneUnit } from './context';

const STEPS = { full: 26, software: 12 } as const;
const LENGTH = { engines: 34, boosters: 105, wide: 60 } as const;
const LIGHT = { along: -14, power: 6000, core: 0.05, reach: 260 } as const;
const GLOW = { along: -20, boosters: 5.5, engines: 0.9 } as const;
const LIGHT_TONE = '#ffa04d';
const AFAR_M = { from: 35, to: 90 } as const;
const LEAST_ROOM = 0.6;

export interface Glow {
  readonly at: { value: Vector3 };
  readonly power: { value: number };
}

export interface Plume extends SceneUnit {
  readonly light: PointLight;
  readonly glow: Glow;
}

export function buildPlume(context: PartContext, axis: Group): Plume {
  const uLength = level(1);
  const uTopWide = level(9);
  const uWide = level(12);
  const uBoosters = level(0);
  const uEngines = { value: new Vector4() };
  const uSpread = level(1);
  const uSmoky = level(1);
  const uInside = level(0);
  const uAfar = level(1);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uLength, uTopWide, uWide, uBoosters, uEngines, uSpread, uSmoky, uInside, uAfar },
    {
      vertexShader: PLUME_VERTEX,
      fragmentShader: PLUME_FRAGMENT,
      ...COVERING,
      defines: { PLUME_STEPS: context.software ? STEPS.software : STEPS.full },
    },
  );
  const geometry = new CylinderGeometry(1, 1, 1, 40, 1).translate(0, -0.5, 0);
  const mesh = unpicked(new Mesh(context.tracker.track(geometry), material));
  mesh.name = 'plume';
  mesh.renderOrder = LAYERS.plume;
  axis.add(mesh);
  const eye = new Vector3();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    const share = clamp(-eye.y / uLength.value, 0, 1);
    const wide = lerp(uTopWide.value, uWide.value, share) + LEAST_ROOM;
    const beside = -eye.y > -LEAST_ROOM && -eye.y < uLength.value + LEAST_ROOM;
    uInside.value = beside && Math.hypot(eye.x, eye.z) < wide ? 1 : 0;
    uAfar.value = smoothstep(eye.length(), AFAR_M.from, AFAR_M.to);
  };
  const light = new PointLight(LIGHT_TONE, 0, LIGHT.reach, 1.6);
  const at = vector();
  const power = level(0);
  return {
    light,
    glow: { at, power },
    setState({ fire, pose, place }: AssemblyState) {
      const engines = Math.max(...fire.engines);
      const { boosters, spread } = fire;
      mesh.visible = engines > 0 || boosters > 0;
      uBoosters.value = boosters > 0 ? 0.35 + 0.65 * boosters : 0;
      uEngines.value.set(...fire.engines);
      uSpread.value = spread;
      uSmoky.value = 1 - smoothstep(place.heightKm, 12, 34);
      const open = spread - 1;
      const growing = clamp(boosters * 3, 0, 1);
      uLength.value =
        boosters > 0 ? LENGTH.boosters * (0.3 + 0.7 * growing) : LENGTH.engines + open * 12;
      const wide =
        boosters > 0
          ? 9 + uLength.value * (0.09 + 0.085 * open)
          : 4 + uLength.value * (0.06 + 0.1 * open);
      uTopWide.value = boosters > 0 ? 8.6 + open * 0.9 : 5 + open * 1.1;
      uWide.value = wide + open * 1.5;
      const ground = 1 - smoothstep(place.heightKm, 0.4, 3);
      light.intensity = LIGHT.power * (boosters * (0.25 + 0.75 * ground) + LIGHT.core * engines);
      light.position.set(...axisPoint(pose, LIGHT.along));
      at.value.set(...axisPoint(pose, GLOW.along));
      power.value = GLOW.boosters * boosters + GLOW.engines * engines;
    },
  };
}
