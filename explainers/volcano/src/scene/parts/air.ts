import { Color, Vector2, Vector3, Vector4 } from 'three';
import type { ColorRepresentation, IUniform } from 'three';

export type Point = readonly [x: number, y: number, z: number];

export interface FireLight {
  readonly at: Point;
  readonly power: number;
}

export interface AirLook {
  readonly sun: Point;
  readonly sunTone: ColorRepresentation;
  readonly sunPower: number;
  readonly skyTone: ColorRepresentation;
  readonly skyPower: number;
  readonly earthTone: ColorRepresentation;
  readonly earthPower: number;
  readonly hazeTone: ColorRepresentation;
  readonly hazePower: number;
  readonly hazeM: number;
  readonly night: number;
}

export type Uniforms = Record<string, IUniform>;

export interface Air {
  readonly uniforms: Uniforms;
  readonly version: () => number;
  setTime(seconds: number): void;
  setLook(look: AirLook): void;
  setWind(eastMs: number, southMs: number): void;
  setFires(fires: readonly [FireLight, FireLight]): void;
}

export function createAir(): Air {
  const uTime = { value: 0 };
  const uNight = { value: 0 };
  const uSun = { value: new Vector3(0, 1, 0) };
  const uSunTone = { value: new Color() };
  const uSkyTone = { value: new Color() };
  const uEarthTone = { value: new Color() };
  const uHazeTone = { value: new Color() };
  const uHazeM = { value: 1 };
  const uWind = { value: new Vector2() };
  const uFires = { value: [new Vector4(), new Vector4()] };
  let version = 0;
  return {
    version: () => version,
    uniforms: {
      uTime,
      uNight,
      uSun,
      uSunTone,
      uSkyTone,
      uEarthTone,
      uHazeTone,
      uHazeM,
      uWind,
      uFires,
    },
    setTime(seconds) {
      uTime.value = seconds;
    },
    setLook(look) {
      version += 1;
      uSun.value.set(...look.sun).normalize();
      uSunTone.value.set(look.sunTone).multiplyScalar(look.sunPower);
      uSkyTone.value.set(look.skyTone).multiplyScalar(look.skyPower);
      uEarthTone.value.set(look.earthTone).multiplyScalar(look.earthPower);
      uHazeTone.value.set(look.hazeTone).multiplyScalar(look.hazePower);
      uHazeM.value = look.hazeM;
      uNight.value = look.night;
    },
    setWind(eastMs, southMs) {
      version += 1;
      uWind.value.set(eastMs, southMs);
    },
    setFires(fires) {
      version += 1;
      fires.forEach(({ at, power }, index) => uFires.value[index].set(...at, power));
    },
  };
}
