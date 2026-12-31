import { Color, Matrix4, Vector2, Vector3 } from 'three';
import type { IUniform, Texture } from 'three';
import type { AssemblyState } from '../../ids';
import type { Aurora } from '../aurora';

const value = <T>(first: T): IUniform<T> => ({ value: first });

const STARLIGHT = new Color(0.03, 0.052, 0.1);
const WARM = new Color(1.1, 0.46, 0.12);
const SNOW_PER_LIGHT = 0.5;
const LONG_S = 8;
const EYE_BRIGHT = 0.7;

export function groundUniforms() {
  return {
    uPicture: value<Texture | null>(null),
    uGlow: value<Texture | null>(null),
    uNoise: value<Texture | null>(null),
    uPictureSize: value(new Vector2(1, 1)),
    uLens: value(new Matrix4()),
    uLensBack: value(new Matrix4()),
    uSky: value(new Vector3()),
    uSkyX: value(new Vector3()),
    uSkyY: value(new Vector3()),
    uSkyZ: value(new Vector3()),
    uStarlight: value(new Vector3()),
    uWindow: value(new Vector3()),
    uDoor: value(new Vector2()),
    uBright: value(1),
    uEye: value(0),
    uPerKr: value(1),
    uScreen: value(1),
    uTime: value(0),
    uTwinkle: value(0),
    uDots: value(1),
    uStarGain: value(1),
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
  const from = (normal: Vector3) => {
    const { r, g, b } = aurora.lightOnGround(site, normal.clone().transformDirection(toEarth));
    return new Vector3(r, g, b).multiplyScalar(SNOW_PER_LIGHT);
  };
  const middle = uniforms.uSky.value.set(0, 0, 0);
  const slopes = [uniforms.uSkyX.value, uniforms.uSkyY.value, uniforms.uSkyZ.value];
  AXES.forEach((axis, index) => {
    const [ahead, behind] = [from(axis), from(axis.clone().negate())];
    slopes[index].subVectors(ahead, behind).multiplyScalar(0.5);
    middle.addScaledVector(ahead.add(behind), 1 / 6);
  });
}

export function exposeLand(uniforms: GroundUniforms, { capture }: AssemblyState, eye: number) {
  const camera = capture.mode === 'camera' ? (capture.seconds / LONG_S) ** 0.6 : 1;
  const bright = camera + (EYE_BRIGHT - camera) * eye;
  uniforms.uEye.value = eye;
  uniforms.uPerKr.value = capture.gain;
  uniforms.uStarlight.value.set(STARLIGHT.r, STARLIGHT.g, STARLIGHT.b).multiplyScalar(bright);
  uniforms.uWindow.value.set(WARM.r, WARM.g, WARM.b);
  uniforms.uStarGain.value = bright;
}
