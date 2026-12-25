import { clamp, lerp, smoothstep } from '@core/math';
import { clampedCurve } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import { ANDES, SLAB, eastCoastX } from '../../model/layout';
import type { MapPoint } from '../../model/layout';
import { altitudeToY, latToZ, lonToX, zToLat } from '../../model/scale';
import { hills, ridges } from './noise';
import { TOWN, townDistance } from './town';

type LatKeys = readonly Key<number>[];

const CARIBBEAN: readonly MapPoint[] = [
  [276.9, 9.6],
  [279.4, 9.1],
  [281.4, 9.6],
  [283, 8.6],
  [284.4, 10.2],
  [286, 11.2],
  [288.6, 12.4],
  [289.6, 11.2],
  [292, 10.6],
  [297.5, 10.7],
  [297.5, 21],
  [272.9, 21],
  [272.2, 18.4],
  [271.4, 16],
  [276.6, 15.8],
  [276.4, 12.4],
  [276.2, 10.8],
];

const GULF: readonly MapPoint[] = [
  [262.4, 21],
  [263.9, 19],
  [265.6, 18.2],
  [268.3, 18.6],
  [269.6, 19.8],
  [269.9, 21],
];

const EAST_SEAS = [CARIBBEAN, GULF].map((outline) =>
  outline.map(([lonE, latN]): readonly [number, number] => [lonToX(lonE), latToZ(latN)]),
);

const EAST_ISLANDS = [
  { x: lonToX(281.5), z: latToZ(20.3), halfX: 0.62, halfZ: 0.17, km: 0.7 },
  { x: lonToX(288.6), z: latToZ(18.9), halfX: 0.44, halfZ: 0.36, km: 1.3 },
  { x: lonToX(282.7), z: latToZ(18.1), halfX: 0.17, halfZ: 0.11, km: 0.8 },
  { x: lonToX(293.5), z: latToZ(18.2), halfX: 0.15, halfZ: 0.09, km: 0.6 },
] as const;

const CREST_KM: LatKeys = [
  [-12, 5],
  [-6, 4.9],
  [-4, 4.3],
  [-1, 5.2],
  [4, 4.4],
  [6.5, 3.4],
  [8, 1.1],
  [9.6, 3],
  [11.5, 1],
  [13.5, 1.6],
  [15.5, 3.4],
  [17.5, 2.8],
  [21, 3],
];

const RANGE = {
  first: { at: 0.86, half: 0.25 },
  second: { at: 1.36, half: 0.27, share: 0.86 },
  narrows: { from: 7, to: 10, at: 0.34, half: 0.2 },
} as const;

const SHORE = {
  below: -0.52,
  brink: -0.4,
  top: 0.1,
  climb: 0.26,
  outer: -0.12,
  shelf: 0.55,
} as const;
const LOWLAND_KM = { least: 0.12, more: 0.45 } as const;
const DESERT = { from: -2.6, to: -4.6, half: 0.9 } as const;
const TOWN_BEACH = { from: 0.03, to: 0.15 } as const;
const COAST_WOBBLE = 0.035;
export const CARIBBEAN_Y = -0.02;
export const CARIBBEAN_BED_Y = CARIBBEAN_Y - 0.05;
const OTHER_SHORE = 0.09;

function ridge(offset: number, half: number): number {
  return Math.exp(-((offset / half) ** 2));
}

function outlineDistance(x: number, z: number, outline: readonly (readonly [number, number])[]) {
  let nearest = Infinity;
  let inside = false;
  outline.forEach(([toX, toZ], index) => {
    const [fromX, fromZ] = outline[(index + outline.length - 1) % outline.length];
    const alongX = toX - fromX;
    const alongZ = toZ - fromZ;
    const share = clamp(
      ((x - fromX) * alongX + (z - fromZ) * alongZ) / (alongX ** 2 + alongZ ** 2),
      0,
      1,
    );
    nearest = Math.min(nearest, Math.hypot(x - fromX - alongX * share, z - fromZ - alongZ * share));
    const crosses = toZ > z !== fromZ > z;
    if (crosses && x < fromX + (alongX * (z - fromZ)) / alongZ) inside = !inside;
  });
  return inside ? -nearest : nearest;
}

function islandDistance(x: number, z: number): number {
  return EAST_ISLANDS.reduce((nearest, island) => {
    const off = Math.hypot((x - island.x) / island.halfX, (z - island.z) / island.halfZ);
    return Math.min(nearest, (off - 1) * Math.min(island.halfX, island.halfZ));
  }, Infinity);
}

function otherSeaDistance(x: number, z: number): number {
  const wobble = (hills(x * 3.1, z * 3.1, 3) - 0.5) * 2 * COAST_WOBBLE;
  const open = Math.min(...EAST_SEAS.map((outline) => outlineDistance(x, z, outline)));
  return Math.max(open, -islandDistance(x, z)) + wobble;
}

function rangeKm(inland: number, lat: number, x: number, z: number): number {
  const { first, second, narrows } = RANGE;
  const thin = smoothstep(lat, narrows.from, narrows.to);
  const at = lerp(first.at, narrows.at, thin);
  const front = ridge(inland - at, lerp(first.half, narrows.half, thin));
  const back = ridge(inland - second.at, second.half) * second.share * (1 - thin);
  const rough = 0.72 * ridges(x * 1.9, z * 1.1, 3) + 0.28 * hills(x * 4.4, z * 3.1, 3);
  const fine = ridges(x * 5.2, z * 4.4, 3);
  const crest = clampedCurve(CREST_KM, lat) / ANDES.peakKm;
  const shape = Math.max(front, back) * 0.86 + Math.min(front, back) * 0.3;
  return ANDES.peakKm * crest * shape * (0.46 + 0.72 * rough + 0.2 * (fine - 0.4));
}

export function inlandAt(x: number, z: number): number {
  const wobble = (hills(z * 2.6, 4.4, 3) - 0.5) * 2 * COAST_WOBBLE;
  return x - eastCoastX(zToLat(z)) - wobble;
}

function shoreY(inland: number): number {
  const { below, brink, top, climb, outer, shelf } = SHORE;
  if (inland < outer) {
    return lerp(below, SLAB.floor, clamp((outer - inland) / shelf, 0, 1) ** 0.72);
  }
  if (inland < 0) return lerp(below, brink, 1 - inland / outer);
  return lerp(brink, top, smoothstep(inland, 0, climb));
}

export function eastLandY(x: number, z: number): number {
  const lat = zToLat(z);
  const inland = inlandAt(x, z);
  if (inland <= 0) return shoreY(inland);
  const sea = otherSeaDistance(x, z);
  const dry = smoothstep(sea, 0, OTHER_SHORE);
  const rises = smoothstep(inland, 0.1, 0.5);
  const lowland = LOWLAND_KM.least + LOWLAND_KM.more * hills(x * 1.7, z * 1.7, 4) ** 2;
  const km = (rangeKm(inland, lat, x, z) + lowland * rises) * smoothstep(sea, 0, 0.32);
  const y = shoreY(inland) + altitudeToY(km);
  const beach = 1 - smoothstep(inland, TOWN_BEACH.from, TOWN_BEACH.to);
  const wild = smoothstep(townDistance(x, z), TOWN.flat, TOWN.fades);
  const settled = lerp(TOWN.y, y, Math.max(wild, beach));
  return dry === 1 ? settled : lerp(CARIBBEAN_BED_Y, y, dry);
}

export function desertAt(x: number, z: number): number {
  const lat = zToLat(z);
  const south = smoothstep(-lat, -DESERT.from, -DESERT.to);
  return south * (1 - smoothstep(inlandAt(x, z), DESERT.half * 0.55, DESERT.half));
}
