import { Color, Vector3, Vector4 } from 'three';
import type { IUniform, Texture } from 'three';
import { clamp, smoothstep, toRadians } from '@core/math';
import type { GroundReading, GroundView, LocalLook } from '../../ids';
import { createShadowUniforms, setShadow } from '../shadowGlsl';
import { azel, vectorOf } from '../stage';
import { TRUE_SUN } from './constants';
import { AIR } from './shaders/air';

const EXPOSURE = 4.2;
const GLARE = { power: 0.3, gone: 2e-6, full: 1.4e-5 } as const;
const STEEL = { from: 0.45, to: 0.01, most: 0.14 } as const;
const DARK_BELOW = 0.0012;
const SHARPEST = 0.16;
const BITE = 2.2;
const LOWEST_SUN = 0.1;
const HALF_TURN = Math.PI;

const value = <T>(first: T): IUniform<T> => ({ value: first });

export function groundUniforms() {
  return {
    ...createShadowUniforms(),
    uStand: value(new Vector3()),
    uEast: value(new Vector3()),
    uNorth: value(new Vector3()),
    uUp: value(new Vector3()),
    uSun: value(new Vector3(1, 0, 0)),
    uSunTone: value(new Color()),
    uMoon: value(new Vector3()),
    uArc: value(HALF_TURN),
    uLeft: value(1),
    uGain: value(1),
    uSteel: value(0),
    uGlare: value(1),
    uDark: value(0),
    uSoft: value(TRUE_SUN),
    uLamp: value(0),
    uFlash: value(0),
    uGlasses: value(0),
    uTime: value(0),
    uDots: value(1),
    uSoftGlass: value(1),
    uBite: value(1),
    uDapple: value(0),
    uSky: value<Texture | null>(null),
    uAround: value<Texture | null>(null),
    uNoise: value<Texture | null>(null),
    uSkyRows: value(new Vector4()),
  };
}

export type GroundUniforms = ReturnType<typeof groundUniforms>;

export function openArc({ offset, ratio, separation }: LocalLook): number {
  if (separation >= 1 + ratio || separation === 0) return HALF_TURN;
  const reach = Math.hypot(...offset);
  return Math.acos(clamp((ratio ** 2 - 1 - reach ** 2) / (2 * reach), -1, 1));
}

function sunTone(altitudeDeg: number, into: Color): void {
  const rise = Math.max(Math.sin(toRadians(altitudeDeg)), LOWEST_SUN);
  const [r, g, b] = AIR.rayleigh.map((loss) =>
    Math.exp(-(loss * AIR.rayleighKm + AIR.haze * AIR.hazeKm) / rise),
  );
  into.setRGB(r, g, b);
}

export function light(uniforms: GroundUniforms, reading: GroundReading, view: GroundView): void {
  const { look, shadow, stand, basis, brightness, lamp } = reading;
  setShadow(uniforms, shadow);
  uniforms.uStand.value.copy(vectorOf(stand));
  uniforms.uEast.value.copy(vectorOf(basis.east));
  uniforms.uNorth.value.copy(vectorOf(basis.north));
  uniforms.uUp.value.copy(vectorOf(basis.up));
  uniforms.uSun.value.copy(azel(look.azimuthDeg, look.altitudeDeg));
  sunTone(look.altitudeDeg, uniforms.uSunTone.value);
  uniforms.uMoon.value.set(look.offset[0], look.offset[1], look.ratio);
  uniforms.uArc.value = openArc(look);
  uniforms.uLeft.value = look.left;
  uniforms.uGain.value = EXPOSURE * brightness;
  uniforms.uSteel.value = STEEL.most * smoothstep(-look.left, -STEEL.from, -STEEL.to);
  uniforms.uGlare.value =
    (look.left * brightness) ** GLARE.power * smoothstep(look.left, GLARE.gone, GLARE.full);
  uniforms.uDark.value = 1 - smoothstep(look.left, 0, DARK_BELOW);
  uniforms.uSoft.value = TRUE_SUN * Math.max(Math.sqrt(1 - look.covered), SHARPEST);
  uniforms.uBite.value = 1 + BITE * look.covered ** 2;
  uniforms.uDapple.value = view === 'floor' ? 1 + look.covered ** 2 : 0;
  uniforms.uLamp.value = lamp;
  uniforms.uSoftGlass.value = smoothstep(look.left, 0, DARK_BELOW);
}
