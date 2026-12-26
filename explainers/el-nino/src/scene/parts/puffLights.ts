import { lerp } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { TOWERS } from '../constants';
import { FAIR_CLOUDS } from './cloudHomes';
import type { Puff } from './cloudPuffs';

export interface PuffLight {
  readonly sun: number;
  readonly sky: number;
}

interface Ball {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly cover: number;
}

type Direction = readonly [x: number, y: number, z: number];

const TYPICAL = { foot: 1.5, height: 4.4 } as const;
const SHADES = { sun: 1, sky: 0.62, spread: 0.7 } as const;
const THIN_LETS_THROUGH = 0.75;
const FAIR_LIGHT = { share: 0.7, sun: 1, sky: 2.1 } as const;
const SHARED_SPREAD = 2.4;
const UP: Direction = [0, 1, 0];

function ballOf({ at, size, thin }: Puff): Ball {
  const { foot, height } = TYPICAL;
  return {
    x: at[0] * foot,
    y: at[1] * height,
    z: at[2] * foot,
    radius: Math.sqrt(size[0] * size[1]) * foot,
    cover: 1 - THIN_LETS_THROUGH * thin,
  };
}

function shadeToward([toX, toY, toZ]: Direction, spot: Ball, others: readonly Ball[]): number {
  let shade = 0;
  for (const { x, y, z, radius, cover } of others) {
    const offX = x - spot.x;
    const offY = y - spot.y;
    const offZ = z - spot.z;
    const along = offX * toX + offY * toY + offZ * toZ;
    if (along <= 0) continue;
    const beside = offX * offX + offY * offY + offZ * offZ - along * along;
    const hides = Math.exp(-beside / (radius * radius * SHADES.spread));
    shade += hides * Math.min(along / radius, 1) * cover;
  }
  return shade;
}

function sharedLight(spot: Ball, balls: readonly Ball[], lights: readonly PuffLight[]): PuffLight {
  let sun = 0;
  let sky = 0;
  let total = 0;
  balls.forEach(({ x, y, z }, index) => {
    const apart = (x - spot.x) ** 2 + (y - spot.y) ** 2 + (z - spot.z) ** 2;
    const weight = Math.exp(-apart / (spot.radius ** 2 * SHARED_SPREAD));
    sun += lights[index].sun * weight;
    sky += lights[index].sky * weight;
    total += weight;
  });
  return { sun: sun / total, sky: sky / total };
}

function lightsOfHome(balls: readonly Ball[], key: Direction): PuffLight[] {
  const own = balls.map((ball) => ({
    sun: Math.exp(-shadeToward(key, ball, balls) * SHADES.sun),
    sky: Math.exp(-shadeToward(UP, ball, balls) * SHADES.sky),
  }));
  return balls.map((ball) => sharedLight(ball, balls, own));
}

function brightened({ sun, sky }: PuffLight): PuffLight {
  const { share } = FAIR_LIGHT;
  return { sun: lerp(sun, FAIR_LIGHT.sun, share), sky: lerp(sky, FAIR_LIGHT.sky, share) };
}

export function* puffLights(puffs: readonly Puff[], key: Direction): Steps<PuffLight[]> {
  const lights: PuffLight[] = [];
  let from = 0;
  while (from < puffs.length) {
    const { home } = puffs[from];
    const next = puffs.findIndex((puff, index) => index > from && puff.home !== home);
    const to = next === -1 ? puffs.length : next;
    const isFair = home >= TOWERS && home < TOWERS + FAIR_CLOUDS;
    const found = lightsOfHome(puffs.slice(from, to).map(ballOf), key);
    lights.push(...(isFair ? found.map(brightened) : found));
    from = to;
    if (!isFair) yield;
  }
  return lights;
}
