import { Color, Matrix4, Vector2, Vector3 } from 'three';
import type { IUniform, Texture } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { AssemblyState } from '../../ids';
import type { Aurora } from '../aurora';
import { lightOnGround } from './skyLight';

const value = <T>(first: T): IUniform<T> => ({ value: first });

const STARLIGHT = new Color(0.014, 0.036, 0.092);
const WARM = new Color(1.1, 0.46, 0.12);
const SNOW_PER_LIGHT = 0.24;
const SHADE = { most: 0.6, from: 0.01, full: 0.2 } as const;
const LONG_S = 8;
const LONG_POWER = 0.6;
const EYE_BRIGHT = 0.7;
const NIGHT_SHARE = 0.5;
const SCREEN_OVER_EYE = 2;

export function groundUniforms() {
  return {
    uPicture: value<Texture | null>(null),
    uGlow: value<Texture | null>(null),
    uNoise: value<Texture | null>(null),
    uPictureSize: value(new Vector2(1, 1)),
    uLens: value(new Matrix4()),
    uLensBack: value(new Matrix4()),
    uMirror: value<Texture | null>(null),
    uRight: value(new Vector3(1, 0, 0)),
    uAhead: value(new Vector3(0, 0, -1)),
    uShift: value(0),
    uSky: value(new Vector3()),
    uSkyX: value(new Vector3()),
    uSkyY: value(new Vector3()),
    uSkyZ: value(new Vector3()),
    uStarlight: value(new Vector3()),
    uWindow: value(new Vector3()),
    uDoor: value(new Vector2()),
    uFrom: value(new Vector2(0, -1)),
    uShade: value(0),
    uPipe: value(new Vector3()),
    uNight: value(1),
    uEye: value(0),
    uPerKr: value(1),
    uScreen: value(1),
    uTime: value(0),
    uFocal: value(1),
    uTwinkle: value(0),
    uDots: value(1),
    uStarGain: value(1),
    uLines: value(0),
    uHush: value(1),
    uTops: value(1),
  };
}

export type GroundUniforms = ReturnType<typeof groundUniforms>;

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;

export function lightLand(
  uniforms: GroundUniforms,
  aurora: Aurora,
  toEarth: Matrix4,
  eye: Vector3,
): void {
  const site = eye.clone().applyMatrix4(toEarth);
  const lightFrom = (normal: Vector3) => {
    const { r, g, b } = lightOnGround(aurora, site, normal.clone().transformDirection(toEarth));
    return new Vector3(r, g, b).multiplyScalar(SNOW_PER_LIGHT);
  };
  const middle = uniforms.uSky.value.set(0, 0, 0);
  const slopes = [uniforms.uSkyX.value, uniforms.uSkyY.value, uniforms.uSkyZ.value];
  AXES.forEach((axis, index) => {
    const [ahead, behind] = [lightFrom(axis), lightFrom(axis.clone().negate())];
    slopes[index].subVectors(ahead, behind).multiplyScalar(0.5);
    middle.addScaledVector(ahead.add(behind), 1 / 6);
  });
  const from = uniforms.uFrom.value.set(slopes[0].y, slopes[2].y);
  uniforms.uShade.value = SHADE.most * smoothstep(from.length(), SHADE.from, SHADE.full);
  from.normalize();
}

export function exposeLand(uniforms: GroundUniforms, { capture }: AssemblyState, eye: number) {
  const camera = capture.mode === 'camera' ? (capture.seconds / LONG_S) ** LONG_POWER : 1;
  const bright = lerp(camera, EYE_BRIGHT, eye);
  uniforms.uEye.value = eye;
  uniforms.uPerKr.value = capture.gain;
  uniforms.uStarlight.value.set(STARLIGHT.r, STARLIGHT.g, STARLIGHT.b).multiplyScalar(bright);
  uniforms.uWindow.value.set(WARM.r, WARM.g, WARM.b);
  uniforms.uStarGain.value = bright;
  uniforms.uNight.value = lerp(1, bright, NIGHT_SHARE);
  uniforms.uScreen.value = lerp(1, SCREEN_OVER_EYE, eye);
}
