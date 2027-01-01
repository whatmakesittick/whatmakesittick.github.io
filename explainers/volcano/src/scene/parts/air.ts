import { Color, Vector2, Vector3, Vector4 } from 'three';
import { clamp, smoothstep, toRadians } from '@core/math';
import type { AssemblyState } from '../../ids';
import { VENT_IDS } from '../../ids';
import { BLOCK, LIFT_SOURCE, VENTS, liftUnits, toMetres, windDirection, windMs } from '../../model';
import { FADE_S, OUTER } from '../constants';
import type { SceneUnit, Uniforms } from './context';
import { createDaylight, lightInto } from './daylight';
import { Easing } from './easing';

const LAP_S = 3600;
const EARTH_RADIUS_M = 6_371_000;
const M_PER_KM = 1000;
const FIRE = { share: 0.4, fullM: 300, bend: 0.6, day: 0.12 } as const;
const HIGH_SUN = { tone: '#ffb98a', power: 1.7 } as const;
const ROOM_FROM = 0.35;
const CLEAR_KM = 230;
const NEARLY = 1e-3;
const RAGGED = 1.4;

export class Air implements SceneUnit {
  readonly uniforms: Uniforms;
  private readonly look: Easing;
  private readonly plain: Easing;
  private readonly daylight = createDaylight();
  private readonly highSun = new Color(HIGH_SUN.tone).multiplyScalar(HIGH_SUN.power);
  private readonly lifts: Easing;
  private tilt = 0;
  private changes = 0;

  constructor(stillness: boolean) {
    this.look = new Easing(FADE_S.look, stillness);
    this.plain = new Easing(FADE_S.plain, stillness);
    this.lifts = new Easing(FADE_S.ground, stillness);
    const { top, low, band, middle, sun, sky, earth } = this.daylight;
    this.uniforms = {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uSun: { value: new Vector3(0, 1, 0) },
      uSunTone: { value: sun },
      uHighSunTone: { value: new Color() },
      uShadowM: { value: 0 },
      uSkyTone: { value: sky },
      uEarthTone: { value: earth },
      uTop: { value: top },
      uLow: { value: low },
      uBand: { value: band },
      uMiddle: { value: middle },
      uGlow: { value: 0 },
      uStars: { value: 0 },
      uSkies: { value: new Vector2() },
      uHazeM: { value: 1 },
      uWind: { value: new Vector2() },
      uWay: { value: new Vector2(1, 0) },
      uFires: { value: VENT_IDS.map(() => new Vector4()) },
      uLift: { value: 0 },
      uCut: { value: BLOCK.south },
      uPlain: { value: OUTER },
      uRoom: { value: 0 },
    };
  }

  get version(): number {
    return this.changes;
  }

  get cut(): number {
    return this.uniforms.uRoom.value;
  }

  liftAt(x: number, z: number): number {
    return liftUnits(x, z, this.tilt * this.lifts.value);
  }

  isOpen(x: number, z: number, inSeconds: number): boolean {
    const { west, east, north, south } = BLOCK;
    const away = Math.hypot(x - clamp(x, west, east), z - clamp(z, north, south));
    if (away > 0) return this.plainIn(inSeconds) * RAGGED < away;
    return z > this.frontIn(inSeconds);
  }

  setState({ look, sun, wind, vents, tilt, show, column }: AssemblyState): void {
    this.changes += 1;
    this.look.aim(look === 'cut' ? 1 : 0);
    this.plain.aim(look === 'cut' ? 0 : 1);
    this.lifts.aim(show.ground ? 1 : 0);
    this.tilt = tilt;
    const { uniforms, daylight } = this;
    lightInto(daylight, sun.elevationDeg);
    uniforms.uSun.value.set(...sun.direction);
    uniforms.uNight.value = daylight.night;
    uniforms.uGlow.value = daylight.glow;
    uniforms.uStars.value = daylight.stars;
    uniforms.uSkies.value.set(daylight.daySky, daylight.duskSky);
    uniforms.uHazeM.value = (column ? CLEAR_KM : daylight.hazeKm) * M_PER_KM;
    const below = toRadians(Math.max(0, -sun.elevationDeg));
    uniforms.uShadowM.value = EARTH_RADIUS_M * (1 / Math.cos(below) - 1);
    const high = smoothstep(sun.elevationDeg, 12, 2);
    uniforms.uHighSunTone.value.copy(daylight.sun).lerp(this.highSun, high);
    const [x, , z] = windDirection(wind);
    uniforms.uWay.value.set(x, z);
    uniforms.uWind.value.set(x, z).multiplyScalar(windMs(wind));
    this.lightFires(vents);
    this.place();
  }

  update(deltaSeconds: number): boolean {
    const moving = [this.look, this.plain, this.lifts].map((easing) =>
      easing.advance(deltaSeconds),
    );
    if (!moving.includes(true)) return false;
    this.changes += 1;
    this.place();
    return true;
  }

  run(deltaSeconds: number): void {
    const { uTime } = this.uniforms;
    uTime.value = (uTime.value + deltaSeconds) % LAP_S;
  }

  private frontIn(seconds: number): number {
    const front = BLOCK.south * (1 - smoothstep(this.look.after(seconds), ROOM_FROM, 1));
    return front < NEARLY ? 0 : front;
  }

  private plainIn(seconds: number): number {
    return OUTER * smoothstep(this.plain.after(seconds)) ** 4;
  }

  private place(): void {
    const { look, uniforms } = this;
    const [x, , z] = LIFT_SOURCE;
    uniforms.uLift.value = this.liftAt(x, z);
    uniforms.uPlain.value = this.plainIn(0);
    uniforms.uCut.value = this.frontIn(0);
    uniforms.uRoom.value = look.value;
  }

  private lightFires(vents: AssemblyState['vents']): void {
    const { night } = this.daylight;
    VENT_IDS.forEach((vent, index) => {
      const [x, y, z] = VENTS[vent];
      const { fountainM, glow } = vents[vent];
      const power = Math.min(1, fountainM / FIRE.fullM) ** FIRE.bend;
      const seen = FIRE.day + (1 - FIRE.day) * night;
      this.uniforms.uFires.value[index].set(
        toMetres(x),
        toMetres(y) + Math.max(20, fountainM * FIRE.share),
        toMetres(z),
        (power + 0.02 * glow) * seen,
      );
    });
  }
}
