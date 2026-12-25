import { clamp, lerp, smoothstep, wrapInto } from '@core/math';
import { ISLANDS, PIURA } from '../../model/layout';
import { altitudeToY, latToZ, lonToX } from '../../model/scale';
import { TOWERS } from '../constants';
import type { DrawnOcean } from '../drawnOcean';

interface TowerPlan {
  readonly across: number;
  readonly z: number;
  readonly foot: number;
  readonly height: number;
  readonly delay: number;
}

export interface CloudHome {
  x: number;
  y: number;
  z: number;
  foot: number;
  height: number;
  shown: number;
}

const TOWER_PLANS: readonly TowerPlan[] = [
  { across: -0.74, z: -2.5, foot: 1.5, height: 0.78, delay: 0.95 },
  { across: -0.46, z: -1.35, foot: 1.3, height: 0.44, delay: 0.8 },
  { across: -0.3, z: -2.9, foot: 1.7, height: 0.96, delay: 0.7 },
  { across: 0.2, z: -1.6, foot: 1.76, height: 1, delay: 0.25 },
  { across: 0.42, z: -3.1, foot: 1.4, height: 0.6, delay: 0.3 },
  { across: 0.62, z: -1.9, foot: 1.5, height: 0.84, delay: 0 },
  { across: 0.94, z: -1.3, foot: 1.12, height: 0.34, delay: 0.1 },
];

const ANVIL_FROM = 0.75;

export function hasAnvil(home: number): boolean {
  return home < TOWERS ? TOWER_PLANS[home].height > ANVIL_FROM : home >= TOWERS + FAIR_CLOUDS;
}

const FAIR = {
  count: 13,
  west: -4.6,
  east: 10.4,
  drift: 0.035,
  fades: 1.4,
  foot: [0.42, 0.78],
  baseKm: [1.35, 2],
} as const;
const GOLDEN = 0.618;
const FAIR_ROWS = [-1.1, -5.6, -3.1, -6.9, -4.3, -2.2] as const;

export const FAIR_CLOUDS = FAIR.count;
export const LOCAL_CLOUDS = 3;
export const HOMES = TOWERS + FAIR.count + LOCAL_CLOUDS;

const TOWER_BASE_KM = 1.9;
const MOST_DELAY = 1.7;
const WEST_LIMIT = -13;
const WEST_SOFTNESS = 1.6;
const EAST_LIMIT = 10.4;

const ISLANDS_DRY = 0.36;
const ISLANDS_WET = 0.85;

const [SULAWESI, , MINDANAO] = ISLANDS;
const LOCALS = [
  { x: lonToX(PIURA[0]) + 0.05, z: latToZ(PIURA[1]) - 0.35, y: 2.6, foot: 1.05, height: 1.9 },
  {
    x: lonToX(SULAWESI.lonE) + 0.2,
    z: latToZ(SULAWESI.latN) - 0.5,
    y: 2.5,
    foot: 1,
    height: 2.2,
  },
  { x: lonToX(MINDANAO.lonE), z: latToZ(MINDANAO.latN) - 0.2, y: 2.3, foot: 0.9, height: 1.7 },
] as const;

function softly(x: number): number {
  const past = WEST_LIMIT + WEST_SOFTNESS - x;
  if (past <= 0) return Math.min(x, EAST_LIMIT);
  return WEST_LIMIT + WEST_SOFTNESS * Math.exp(-past / WEST_SOFTNESS);
}

export function createHomes(): CloudHome[] {
  return Array.from({ length: HOMES }, () => ({ x: 0, y: 0, z: 0, foot: 1, height: 1, shown: 0 }));
}

export function placeTowers(homes: CloudHome[], ocean: DrawnOcean): void {
  const middle = lonToX(ocean.stormsE);
  const half = lonToX(ocean.stormsE + ocean.stormsHalfWidth) - middle;
  const lag = Math.sin(Math.PI * clamp(ocean.stormsShift, 0, 1)) * MOST_DELAY;
  const base = altitudeToY(TOWER_BASE_KM);
  const top = altitudeToY(ocean.stormsTopKm);
  TOWER_PLANS.forEach(({ across, z, foot, height, delay }, index) => {
    const home = homes[index];
    home.x = softly(middle + across * half - delay * lag);
    home.y = base;
    home.z = z;
    home.foot = foot;
    home.height = (top - base) * height;
    home.shown = 1;
  });
}

export function placeFairClouds(homes: CloudHome[], ocean: DrawnOcean, clock: number): void {
  const { count, west, east, drift, fades, foot, baseKm } = FAIR;
  const middle = lonToX(ocean.stormsE);
  const half = lonToX(ocean.stormsE + ocean.stormsHalfWidth) - middle;
  for (let index = 0; index < count; index += 1) {
    const home = homes[TOWERS + index];
    const share = wrapInto(index * GOLDEN, 1);
    const x = west + wrapInto(share * (east - west) - clock * drift, east - west);
    const size = wrapInto(index * GOLDEN * GOLDEN + 0.3, 1);
    const clear = smoothstep(Math.abs(x - middle), half * 0.75, half * 1.1);
    home.x = x;
    home.z = FAIR_ROWS[index % FAIR_ROWS.length] - share * 0.6;
    home.y = altitudeToY(lerp(baseKm[0], baseKm[1], size));
    home.foot = lerp(foot[0], foot[1], size);
    home.height = home.foot * 0.62;
    home.shown = clear * smoothstep(x, west, west + fades) * smoothstep(east - x, 0, fades);
  }
}

export function localRains({ coastRain, islandRain }: DrawnOcean): readonly number[] {
  const overIslands = smoothstep(islandRain, ISLANDS_DRY, ISLANDS_WET);
  return [coastRain, overIslands, overIslands];
}

export function placeLocalClouds(homes: CloudHome[], ocean: DrawnOcean): void {
  const strengths = localRains(ocean);
  LOCALS.forEach(({ x, y, z, foot, height }, index) => {
    const home = homes[TOWERS + FAIR.count + index];
    const strength = smoothstep(strengths[index], 0, 1);
    home.x = x;
    home.y = altitudeToY(y);
    home.z = z;
    home.foot = foot;
    home.height = height * lerp(0.55, 1, strength);
    home.shown = smoothstep(strengths[index], 0.02, 0.35);
  });
}

const SHADOW = { near: 0.7, far: 3.4, across: 1.2, most: 0.62 } as const;

export function hiddenFromSun(home: CloudHome, homes: readonly CloudHome[]): number {
  return homes.reduce((most, { x, z, height, shown }) => {
    const away = home.x - x;
    if (away <= 0) return most;
    const share = 1 - smoothstep(away, SHADOW.near, SHADOW.far);
    const beside = Math.exp(-(((home.z - z) / SHADOW.across) ** 2));
    const taller = clamp(height / home.height, 0, 1);
    return Math.max(most, share * beside * taller * shown * SHADOW.most);
  }, 0);
}
