import { clamp, lerp, smoothstep } from '@core/math';
import { worldAlong } from '../../../model/route';
import { DECK_VDX_M, DECK_VMR_M, VDX_WORLD_X, VMR_WORLD_X } from '../../../model/scale';

export type Plan2 = readonly [number, number];

export const COAST = { x0: 0, z0: 4500, x1: 7400, z1: 1350, wave: 60, waveLength: 640 } as const;
export const BEACH_M = 70;

export const CREEK = {
  x: worldAlong(2800),
  slope: 0.55,
  bend: 160,
  bendLength: 900,
  width: 300,
  endZ: -4200,
  lagoon: 700,
};
export const DOWNTOWN = { x: worldAlong(10200), z: -1800, radius: 650 };
export const SZR = { startX: worldAlong(9000), z: -600, bendX: 6000, endX: 6800, endZ: -170 };
export const AIRPORT = { x: [-2500, 1600], z: [300, 1650], runway: 900, terminal: 1450 } as const;
export const ROAD_WIDTH = { szr: 74, route: 40, arterial: 26, street: 9 } as const;

export const VDX_SITE = {
  x: VDX_WORLD_X,
  deck: DECK_VDX_M,
  min: [-26, -34] as Plan2,
  max: [30, 56] as Plan2,
  pads: [[0, 0] as Plan2, [2, 31] as Plan2],
};

export const VMR_SITE = {
  x: VMR_WORLD_X,
  deck: DECK_VMR_M,
  half: 15,
  clear: 90,
  plaza: { min: [-32, -48] as Plan2, max: [56, 28] as Plan2 },
  gate: [
    [88, -100],
    [150, -108],
    [96, 92],
    [168, 136],
  ] as Plan2[],
  planters: [
    ...[-24, -10, 4, 18, 32, 46].map((x) => [x, 23] as Plan2),
    ...[-40, -26, -12].map((z) => [50, z] as Plan2),
  ],
};

export const MARINA_PATH: readonly Plan2[] = [
  [8650, 1500],
  [8450, 1000],
  [8100, 560],
  [7620, 170],
  [7190, 15],
];
export const MARINA_WIDTH = 140;
export const PROMENADE_M = 14;

export function coastZ(x: number): number {
  const base = lerp(COAST.z0, COAST.z1, smoothstep(x, COAST.x0, COAST.x1));
  return base + COAST.wave * Math.sin(x / COAST.waveLength);
}

export function szrZ(x: number): number {
  return lerp(SZR.z, SZR.endZ, smoothstep(x, SZR.bendX, SZR.endX));
}

export function creekCentreX(z: number): number {
  return CREEK.x + CREEK.slope * z + CREEK.bend * Math.sin(z / CREEK.bendLength);
}

function segmentDistance(x: number, z: number, [ax, az]: Plan2, [bx, bz]: Plan2): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

export function pathDistance(x: number, z: number, path: readonly Plan2[]): number {
  let best = Infinity;
  for (let i = 1; i < path.length; i += 1)
    best = Math.min(best, segmentDistance(x, z, path[i - 1], path[i]));
  return best;
}

export function creekDistance(x: number, z: number): number {
  const across = Math.abs(x - creekCentreX(z)) / Math.hypot(1, CREEK.slope);
  const lagoon = Math.hypot(x - creekCentreX(CREEK.endZ), z - CREEK.endZ) - CREEK.lagoon;
  const reach = z < CREEK.endZ ? Infinity : across - CREEK.width / 2;
  return Math.min(reach, lagoon);
}

export function waterDistance(x: number, z: number): number {
  const sea = coastZ(x) - z;
  const marina = pathDistance(x, z, MARINA_PATH) - MARINA_WIDTH / 2;
  return Math.min(sea, marina, creekDistance(x, z));
}

export function isWater(x: number, z: number): boolean {
  return waterDistance(x, z) < 0;
}

export function nearVdx(x: number, z: number, margin: number): boolean {
  const lx = x - VDX_SITE.x;
  return (
    lx > VDX_SITE.min[0] - margin &&
    lx < VDX_SITE.max[0] + margin &&
    z > VDX_SITE.min[1] - margin &&
    z < VDX_SITE.max[1] + margin
  );
}

export function nearVmr(x: number, z: number, margin: number): boolean {
  return Math.abs(x - VMR_SITE.x) < margin && Math.abs(z) < margin;
}

export function onVmrPlaza(x: number, z: number, margin: number): boolean {
  const { min, max } = VMR_SITE.plaza;
  const lx = x - VMR_SITE.x;
  return lx > min[0] - margin && lx < max[0] + margin && z > min[1] - margin && z < max[1] + margin;
}

export function onRoad(x: number, z: number, margin: number): boolean {
  const route = Math.abs(z) < ROAD_WIDTH.route / 2 + margin && x > 0 && x < VMR_SITE.x;
  const szr = Math.abs(z - szrZ(x)) < ROAD_WIDTH.szr / 2 + margin;
  return route || szr;
}
