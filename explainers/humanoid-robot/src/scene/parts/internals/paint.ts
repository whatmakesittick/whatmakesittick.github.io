import { Color, DoubleSide } from 'three';
import type { IUniform, Mesh, MeshStandardMaterial } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import type { ActuatorDesignId, ActuatorFocus, RobotReading } from '../../../ids';
import { familyOf } from '../../../model/actuators';
import { FIT_KEYS } from '../../../model/phases';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import type { RobotRole } from '../robot/kit';
import { patchShader } from './cut';
import { glowTone } from './halo';

const TONE = {
  roughness: 0.42,
  metalness: 0.12,
  envMapIntensity: 0.55,
} as const;
const GLOW_GAIN = 0.7;
const GLOW_NEAR_M = 0.8;
const GLOW_FAR_M = 6;
const GLOW_FAR_GAIN = 1.6;
const REVEAL_CURVE = 0.6;
const REVEAL_DARKEN = 0.3;
const FOCUS_HALO = 0.6;
const ASLEEP_DARKEN = 0.5;
const WAVE_SPAN = 0.4;
const WAKE_SECONDS = FIT_KEYS.lightOn - FIT_KEYS.flexStart;
const REACH: Partial<Record<MaterialGroup, number>> = {
  shoulderActuator: 0.3,
  hipActuator: 0.35,
  elbowActuator: 0.55,
  kneeMotor: 0.7,
  ankleActuators: 1,
};

const DARKEN = {
  common: /* glsl */ `uniform float uDarken;
uniform vec3 uDarkTone;`,
  color_fragment: /* glsl */ `diffuseColor.rgb = mix(diffuseColor.rgb, uDarkTone, uDarken);`,
};

export interface Paint {
  readonly design: ActuatorDesignId;
  readonly reach: number;
  readonly darken: IUniform<number>;
  readonly tone: MeshStandardMaterial;
  readonly grey: MeshStandardMaterial;
  readonly glow: Color;
}

export interface Palette {
  paint(group: MaterialGroup, design: ActuatorDesignId, cut?: boolean): Paint;
  use<T extends Mesh>(target: T, paint: Paint): T;
  haloLevel(focus: ActuatorFocus): number;
  apply(focus: ActuatorFocus, shell: number, cameraDistance: number, wake?: number): void;
}

export function wakeOf({ fit, seconds }: RobotReading): number {
  return fit.fitted ? clamp((seconds - FIT_KEYS.flexStart) / WAKE_SECONDS, 0, 1) : 0;
}

export function waveAt(wake: number, reach: number): number {
  const start = reach * (1 - WAVE_SPAN);
  return smoothstep(wake, start, start + WAVE_SPAN);
}

export function palette(context: PartContext, role: RobotRole): Palette {
  const walker = role === 'walker';
  const designs = schemeColors(context.scheme).design;
  const paints = new Map<string, Paint>();
  const greys = new Map<string, MeshStandardMaterial>();
  const users: [Mesh, Paint][] = [];
  const uDarkTone = { value: new Color(FINISH.satinBlack.color) };
  let reveal = 0;
  const sided = (cut: boolean) => (cut ? { side: DoubleSide } : {});
  const cached = <T>(map: Map<string, T>, key: string, make: () => T): T => {
    if (!map.has(key)) map.set(key, make());
    return map.get(key)!;
  };
  return {
    paint(group, design, cut = false) {
      return cached(paints, `${group}|${design}|${cut}`, () => {
        const color = new Color(designs[design]).getHex();
        const tone = materialOf(context, group, { ...TONE, ...sided(cut), color });
        const darken = { value: 0 };
        return {
          design,
          reach: REACH[group] ?? 0,
          darken,
          tone: patchShader(tone, 'humanoid-darken', { uDarken: darken, uDarkTone }, DARKEN),
          grey: cached(greys, `${group}|${cut}`, () =>
            materialOf(context, group, { ...FINISH.blastedAluminium, ...sided(cut) }),
          ),
          glow: glowTone(designs[design]),
        };
      });
    },
    use(target, paint) {
      target.material = paint.tone;
      users.push([target, paint]);
      return target;
    },
    haloLevel(focus) {
      if (walker) return reveal;
      return focus === 'all' ? 1 : FOCUS_HALO;
    },
    apply(focus, shell, cameraDistance, wake = 0) {
      reveal = walker ? Math.pow(1 - shell, REVEAL_CURVE) : 0;
      const far = clamp((cameraDistance - GLOW_NEAR_M) / (GLOW_FAR_M - GLOW_NEAR_M), 0, 1);
      const gain = GLOW_GAIN * lerp(1, GLOW_FAR_GAIN, far);
      users.forEach(([target, paint]) => {
        const lit = focus === 'all' || familyOf(paint.design) === focus;
        target.material = lit ? paint.tone : paint.grey;
      });
      paints.forEach((paint) => {
        const share = walker ? reveal : waveAt(wake, paint.reach);
        paint.darken.value = walker
          ? shell + (1 - shell) * REVEAL_DARKEN
          : lerp(ASLEEP_DARKEN, 0, share);
        paint.tone.emissive.copy(paint.glow).multiplyScalar(focus === 'all' ? share * gain : gain);
      });
    },
  };
}
