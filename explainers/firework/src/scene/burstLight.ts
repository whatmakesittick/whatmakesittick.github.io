import { Vector3 } from 'three';
import { smoothstep } from '@core/math';
import { PALETTE_IDS } from '../ids';
import type { PaletteId, Star } from '../ids';
import { NIGHT, STAR_COLORS } from '../theme';
import type { NightLight } from './parts/night';
import { shownColor } from './parts/starShader';

export interface BurstLight {
  readonly tone: Vector3;
  readonly burning: number;
}

export const EMBER_TONE = shownColor(NIGHT.trail);
export const FLASH_TONE = shownColor(NIGHT.flash).lerp(EMBER_TONE, 0.5);
export const CLIMB_EMBERS = 0.22;
export const LEAST_GLOW_RADIUS_M = 8;
export const FLASH_ON_FAR_SKY = 1.1;

const FULL_LIGHT_STARS = 220;
const LIGHTS_IN_S = 0.12;
const DIMS_IN_S = 0.32;
const CHANGES_IN_S = 0.07;
const GREY_LEFT_OUT = 0.6;

export function glowTone(color: string): Vector3 {
  const tone = shownColor(color);
  const grey = Math.min(tone.x, tone.y, tone.z) * GREY_LEFT_OUT;
  return tone.subScalar(grey);
}

type Tones = readonly [first: Vector3, second: Vector3];

const TONES = Object.fromEntries(
  PALETTE_IDS.map((id): [PaletteId, Tones] => {
    const { first, second } = STAR_COLORS[id];
    return [id, [glowTone(first), glowTone(second)]];
  }),
) as Record<PaletteId, Tones>;

export function crowdShare(stars: number): number {
  return Math.sqrt(Math.min(stars / FULL_LIGHT_STARS, 1));
}

export function starLight({ burn }: Pick<Star, 'burn'>, age: number): number {
  return smoothstep(age, 0, LIGHTS_IN_S) * (1 - smoothstep(age, burn - DIMS_IN_S, burn));
}

export function burstLight(stars: readonly Star[], age: number): BurstLight {
  const tone = new Vector3();
  let burning = 0;
  let whole = 0;
  stars.forEach((star) => {
    const size = star.size * star.size;
    const light = starLight(star, age) * size;
    const [first, second] = TONES[star.palette];
    const half = CHANGES_IN_S / 2;
    const changed = smoothstep(age, star.changeAt - half, star.changeAt + half);
    tone.addScaledVector(first, light * (1 - changed)).addScaledVector(second, light * changed);
    burning += light;
    whole += size;
  });
  return {
    tone: tone.multiplyScalar(crowdShare(stars.length) / whole),
    burning: burning / whole,
  };
}

export function mergedLight({ uLights, uGlow, uBurst }: NightLight): {
  tone: Vector3;
  place: Vector3;
} {
  const tone = new Vector3();
  const place = new Vector3();
  let whole = 0;
  uGlow.value.slice(0, uLights.value).forEach((glow, index) => {
    const weight = Math.max(glow.length(), Number.EPSILON);
    tone.add(glow);
    place.addScaledVector(uBurst.value[index], weight);
    whole += weight;
  });
  return { tone, place: place.divideScalar(Math.max(whole, Number.EPSILON)) };
}
