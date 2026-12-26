import { FULL_TURN, clamp, toRadians, wrapInto } from '@core/math';
import { SHELL_IDS } from '../ids';
import type { NetId, Point, SatellitePick, ShellId } from '../ids';
import { groundAngleRad } from './coverage';
import { ORBIT_HEIGHT_KM, ORBIT_RADIUS_KM } from './scale';

const EARTH_GRAVITY_KM3_S2 = 398_600;
const DEGREES_PER_TURN = 360;
const RING_STEPS = 720;

export const ORBIT_RATE = Math.sqrt(EARTH_GRAVITY_KM3_S2 / ORBIT_RADIUS_KM ** 3);
export const ORBIT_SECONDS = FULL_TURN / ORBIT_RATE;

export const LATITUDE_RANGE = { min: 0, max: 75, step: 1 } as const;

export interface Shell {
  readonly tiltDeg: number;
  readonly planes: number;
  readonly perPlane: number;
  readonly firstNodeDeg: number;
  readonly firstPlaceDeg: number;
}

export const SHELLS: Readonly<Record<ShellId, Shell>> = {
  mid: { tiltDeg: 53, planes: 56, perPlane: 79, firstNodeDeg: 2.2, firstPlaceDeg: 3 },
  low: { tiltDeg: 43, planes: 56, perPlane: 57, firstNodeDeg: 0, firstPlaceDeg: 0 },
  high: { tiltDeg: 70, planes: 36, perPlane: 24, firstNodeDeg: 0, firstPlaceDeg: 0 },
  polar: { tiltDeg: 97.3, planes: 38, perPlane: 35, firstNodeDeg: 0, firstPlaceDeg: 0 },
};

export const FIRST_PICK: SatellitePick = { shell: 'mid', plane: 44, place: 11 };

export function shellSize(id: ShellId): number {
  const { planes, perPlane } = SHELLS[id];
  return planes * perPlane;
}

export const NET_SIZES: Readonly<Record<NetId, number>> = {
  one: 1,
  orbit: SHELLS[FIRST_PICK.shell].perPlane,
  shell: shellSize(FIRST_PICK.shell),
  all: SHELL_IDS.reduce((sum, id) => sum + shellSize(id), 0),
};

export function picksOf(shell: ShellId): SatellitePick[] {
  const { planes, perPlane } = SHELLS[shell];
  return Array.from({ length: planes * perPlane }, (_, index) => ({
    shell,
    plane: Math.floor(index / perPlane),
    place: index % perPlane,
  }));
}

export function smallestNet({ shell, plane, place }: SatellitePick): NetId {
  if (shell !== FIRST_PICK.shell) return 'all';
  if (plane !== FIRST_PICK.plane) return 'shell';
  return place === FIRST_PICK.place ? 'one' : 'orbit';
}

function argumentDeg({ shell, plane, place }: SatellitePick): number {
  const { planes, perPlane, firstPlaceDeg } = SHELLS[shell];
  const alongPlane = (DEGREES_PER_TURN * place) / perPlane;
  const planeShift = (DEGREES_PER_TURN * plane) / (planes * perPlane);
  return firstPlaceDeg + alongPlane + planeShift;
}

export function orbitAngle(pick: SatellitePick, skySeconds: number): number {
  return wrapInto(toRadians(argumentDeg(pick)) + ORBIT_RATE * skySeconds, FULL_TURN);
}

export function satelliteAt(pick: SatellitePick, skySeconds: number): Point {
  const { tiltDeg, planes, firstNodeDeg } = SHELLS[pick.shell];
  const node = toRadians(firstNodeDeg + (DEGREES_PER_TURN * pick.plane) / planes);
  const tilt = toRadians(tiltDeg);
  const angle = orbitAngle(pick, skySeconds);
  const along = Math.cos(angle);
  const across = Math.sin(angle) * Math.cos(tilt);
  return [
    Math.cos(node) * along - Math.sin(node) * across,
    Math.sin(node) * along + Math.cos(node) * across,
    Math.sin(angle) * Math.sin(tilt),
  ];
}

function shareInView(tiltDeg: number, latitude: number): number {
  const sight = Math.cos(groundAngleRad(ORBIT_HEIGHT_KM));
  const highest = Math.sin(toRadians(tiltDeg));
  const [sine, cosine] = [Math.sin(toRadians(latitude)), Math.cos(toRadians(latitude))];
  let sum = 0;
  for (let step = 0; step < RING_STEPS; step += 1) {
    const north = highest * Math.sin(((step + 0.5) / RING_STEPS) * FULL_TURN);
    const reach = (sight - sine * north) / (cosine * Math.sqrt(1 - north * north));
    sum += Math.acos(clamp(reach, -1, 1)) / Math.PI;
  }
  return sum / RING_STEPS;
}

const ringShares = new Map<string, number>();

function cachedShare(shell: ShellId, latitude: number): number {
  const key = `${shell} ${latitude}`;
  const known = ringShares.get(key);
  if (known !== undefined) return known;
  const share = shareInView(SHELLS[shell].tiltDeg, latitude);
  ringShares.set(key, share);
  return share;
}

export function meanInView(net: NetId, latitude: number): number {
  const degree = Math.round(latitude);
  if (net !== 'all') return NET_SIZES[net] * cachedShare(FIRST_PICK.shell, degree);
  return SHELL_IDS.reduce((sum, id) => sum + shellSize(id) * cachedShare(id, degree), 0);
}
