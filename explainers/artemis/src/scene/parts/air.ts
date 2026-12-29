import { Color, Vector2, Vector3 } from 'three';
import type { Camera, Texture, WebGLRenderer } from 'three';
import { smoothstep } from '@core/math';
import type { AssemblyState, Direction, SkyReading } from '../../ids';
import { EARTH_RADIUS_KM, METRES_PER_KM, MOON_RADIUS_KM, PAD_FOCUS } from '../../model/scale';
import { cross, dot, scaled } from '../../model/vectors';
import { sunThrough, surroundingsOf } from '../airLight';
import { MOUND } from '../constants';

export const SUN_LIGHT = 4.6;

const LOWEST_KM = 0.002;
const PAD_SEEN_KM = { full: 34, gone: 52 } as const;
const GLARE = 0.55;
const OPEN_SEA_KM = { full: 12, gone: 30 } as const;
const MOONLIT = 0.95;
const LEAST_FILL = [0.055, 0.066, 0.092] as const;
const NIGHT_FILL = [0.075, 0.115, 0.2] as const;
const GOLD = { sun: [1.55, 1.12, 0.66], sky: [1.5, 0.96, 0.86] } as const;
const GOLD_SPAN = { risen: 0.1, high: 0.62, low: 3, top: 26 } as const;
const STARS_DIMMED = { from: 0.004, to: 0.05 } as const;

function goldenAt(heightKm: number, sunUp: number): number {
  const { risen, high, low, top } = GOLD_SPAN;
  return (1 - smoothstep(sunUp, risen, high)) * (1 - smoothstep(heightKm, low, top));
}

function gilded(share: number, tone: Direction): Direction {
  return [1 + share * (tone[0] - 1), 1 + share * (tone[1] - 1), 1 + share * (tone[2] - 1)];
}

function times(a: Direction, b: Direction): Direction {
  return [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
}

function hiddenBy(sun: Direction, body: Direction, bodyKm: number, radiusKm: number): number {
  const along = dot(sun, body);
  if (along <= 0) return 0;
  const aside = bodyKm * Math.hypot(...cross(sun, body));
  const sunWide = bodyKm * 0.00466;
  return 1 - smoothstep(aside, radiusKm - sunWide, radiusKm + sunWide);
}

export class Air {
  readonly uniforms = {
    uSun: { value: new Vector3(0, 1, 0) },
    uUp: { value: new Vector3(0, 1, 0) },
    uHeightKm: { value: 0 },
    uSunLight: { value: SUN_LIGHT },
    uSunTone: { value: new Color() },
    uSkyLow: { value: new Color() },
    uSkyHigh: { value: new Color() },
    uSkyGlow: { value: new Color() },
    uGroundTone: { value: new Color() },
    uGlowWay: { value: new Vector3(1, 0, 0) },
    uPixel: { value: 0.001 },
    uTime: { value: 0 },
    uPadAt: { value: new Vector2() },
    uNearPad: { value: 1 },
    uGroundY: { value: 0 },
    uRocketUp: { value: 0 },
    uGoldSun: { value: new Vector3(1, 1, 1) },
    uGoldSky: { value: new Vector3(1, 1, 1) },
    uStars: { value: 0 },
    uOpenSea: { value: 0 },
    uMoonShine: { value: 0 },
    uNoise: { value: null as Texture | null },
  };
  readonly glare = { value: new Color() };
  sunSeen = 1;
  moonSeen = 1;
  private readonly size = new Vector2();

  readonly measure = (renderer: WebGLRenderer, _scene: unknown, camera: Camera): void => {
    const { height } = renderer.getDrawingBufferSize(this.size);
    this.uniforms.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * height);
  };

  setState({ sky, pad, place, pose }: AssemblyState): void {
    const { uniforms } = this;
    const up = scaled(sky.earth, -1);
    const onLand = place.heightKm < EARTH_RADIUS_KM && pose.focus === PAD_FOCUS;
    const below = onLand ? MOUND.height : 0;
    const heightKm = Math.max(LOWEST_KM, (below - pad.groundY) / METRES_PER_KM);
    const mu = dot(sky.sun, up);
    const around = surroundingsOf(heightKm, up, sky.sun);
    uniforms.uSun.value.set(...sky.sun);
    uniforms.uUp.value.set(...up);
    uniforms.uHeightKm.value = heightKm;
    this.sunSeen = 1 - this.shadowOf(sky);
    const golden = goldenAt(heightKm, mu);
    const goldSun = gilded(golden, GOLD.sun);
    const goldSky = gilded(golden, GOLD.sky);
    uniforms.uGoldSun.value.set(...goldSun);
    uniforms.uGoldSky.value.set(...goldSky);
    const lit = this.sunSeen * SUN_LIGHT;
    const through = times(scaled(sunThrough(heightKm, mu), lit), goldSun);
    const brightness = Math.max(...around.high) * SUN_LIGHT;
    uniforms.uStars.value = 1 - smoothstep(brightness, STARS_DIMMED.from, STARS_DIMMED.to);
    const byEarth = hiddenBy(sky.moon, sky.earth, sky.radiusKm, EARTH_RADIUS_KM);
    this.moonSeen = 1 - byEarth;
    uniforms.uMoonShine.value = MOONLIT * (0.5 - 0.5 * dot(sky.sun, sky.moon));
    const dusk = 1 - this.sunSeen * smoothstep(Math.max(...through), 0, 0.6);
    uniforms.uSunTone.value.setRGB(...through);
    const tone = (color: Color, light: Direction) =>
      color.setRGB(
        light[0] * SUN_LIGHT + LEAST_FILL[0] + dusk * NIGHT_FILL[0],
        light[1] * SUN_LIGHT + LEAST_FILL[1] + dusk * NIGHT_FILL[1],
        light[2] * SUN_LIGHT + LEAST_FILL[2] + dusk * NIGHT_FILL[2],
      );
    tone(uniforms.uSkyLow.value, times(around.low, goldSky));
    tone(uniforms.uSkyHigh.value, around.high);
    tone(uniforms.uSkyGlow.value, times(around.glowing, goldSky));
    tone(uniforms.uGroundTone.value, around.below);
    uniforms.uGlowWay.value.set(...around.glowWay);
    uniforms.uPadAt.value.set(pad.groundX, 0);
    const home = !(pose.focus === PAD_FOCUS);
    uniforms.uOpenSea.value = home
      ? 1 - smoothstep(place.heightKm, OPEN_SEA_KM.full, OPEN_SEA_KM.gone)
      : 0;
    uniforms.uGroundY.value = pad.groundY;
    uniforms.uRocketUp.value = place.heightKm * METRES_PER_KM;
    const near = 1 - smoothstep(place.heightKm, PAD_SEEN_KM.full, PAD_SEEN_KM.gone);
    uniforms.uNearPad.value = pose.focus === PAD_FOCUS ? near : 0;
    this.glare.value.setRGB(...scaled(through, GLARE / SUN_LIGHT));
  }

  private shadowOf({ sun, earth, moon, radiusKm, moonKm }: SkyReading): number {
    const high = radiusKm > EARTH_RADIUS_KM * 1.2;
    const byEarth = high ? hiddenBy(sun, earth, radiusKm, EARTH_RADIUS_KM) : 0;
    return Math.max(byEarth, hiddenBy(sun, moon, moonKm, MOON_RADIUS_KM));
  }
}
