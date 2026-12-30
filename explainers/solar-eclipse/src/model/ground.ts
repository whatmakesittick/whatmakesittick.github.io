import { smoothstep, toDegrees, toRadians, wrapInto } from '@core/math';
import { SKY_BODY_IDS } from '../ids';
import type { Axes, GroundReading, LocalBasis, SkyBody, SkyBodyId, Vec3 } from '../ids';
import { shadowAt } from './elements';
import { circumstancesOf, lookAt } from './local';
import { PLACES } from './places';
import { axesOf, basisAt, groundPoint } from './shadow';
import { dot, scaled, sum } from './vectors';

export const STANDPOINT = {
  eyeM: 14,
  terraceEyeM: 1.6,
  lighthouse: { azimuthDeg: 112, distanceM: 130, baseM: 8, heightM: 33 },
  gapHeightM: 2.6,
  sunEnlarged: 6,
} as const;

const EARTH_M = 6_371_000;
const BENT_LIGHT = 6 / 7;
const FULL_CIRCLE = 360;

export function curveDropM(distanceM: number): number {
  return (distanceM ** 2 * BENT_LIGHT) / (2 * EARTH_M);
}

export function seaHorizonM(eyeM: number): number {
  return Math.sqrt((2 * EARTH_M * eyeM) / BENT_LIGHT);
}

export function heightAngleDeg(heightM: number, distanceM: number, eyeM: number): number {
  return toDegrees(Math.atan2(heightM - eyeM - curveDropM(distanceM), distanceM));
}

const EYE = { gain: 1.25, floor: 4.5e-4, power: 0.82 } as const;

export function brightnessFor(left: number): number {
  return EYE.gain * (left + EYE.floor) ** -EYE.power;
}

type BodyRow = readonly [azimuthDeg: number, altitudeDeg: number, magnitude: number];

const TABLE_UT = 31_648;

const BODIES: Readonly<Record<SkyBodyId, BodyRow>> = {
  venus: [95, 41, -3.9],
  mercury: [98, 48, -1.5],
  jupiter: [88, 17, -1.7],
  saturn: [251, 37, 0.5],
  sirius: [152, 32, -1.5],
  regulus: [89, 19, 1.4],
  procyon: [122, 43, 0.4],
  pollux: [92, 56, 1.1],
  castor: [87, 59, 1.6],
  capella: [11, 80, 0.1],
  aldebaran: [201, 69, 0.9],
  betelgeuse: [156, 59, 0.5],
  rigel: [177, 46, 0.1],
};

interface Dawn {
  readonly lead: number;
  readonly rise: number;
}

const EARLY: Dawn = { lead: 60, rise: 40 };
const BRIGHT: Dawn = { lead: 15, rise: 20 };
const FAINT: Dawn = { lead: -10, rise: 40 };
const LAMP: Dawn = { lead: 40, rise: 30 };

const DAWNS: Readonly<Partial<Record<SkyBodyId, Dawn>>> = {
  venus: EARLY,
  mercury: BRIGHT,
  jupiter: BRIGHT,
};

export function inTheDark(ut: number, { lead, rise }: Dawn): number {
  const { c2, c3 } = circumstancesOf('aug2', 'tarifa');
  if (c2 === null || c3 === null) return 0;
  const since = Math.min(ut - (c2 - lead), c3 + lead - ut);
  return smoothstep(since, 0, rise);
}

function standAt(ut: number): { axes: Axes; basis: LocalBasis } {
  const axes = axesOf(shadowAt('aug2', ut));
  return { axes, basis: basisAt(axes, PLACES.tarifa) };
}

function towards({ east, north, up }: LocalBasis, azimuthDeg: number, altitudeDeg: number): Vec3 {
  const [turn, height] = [toRadians(azimuthDeg), toRadians(altitudeDeg)];
  return sum(
    scaled(east, Math.sin(turn) * Math.cos(height)),
    scaled(north, Math.cos(turn) * Math.cos(height)),
    scaled(up, Math.sin(height)),
  );
}

const TABLE_BASIS = standAt(TABLE_UT).basis;

function bodyAt(id: SkyBodyId, { east, north, up }: LocalBasis, ut: number): SkyBody {
  const [azimuthDeg, altitudeDeg, magnitude] = BODIES[id];
  const direction = towards(TABLE_BASIS, azimuthDeg, altitudeDeg);
  const turn = Math.atan2(dot(direction, east), dot(direction, north));
  return {
    id,
    azimuthDeg: wrapInto(toDegrees(turn), FULL_CIRCLE),
    altitudeDeg: toDegrees(Math.asin(dot(direction, up))),
    magnitude,
    shown: inTheDark(ut, DAWNS[id] ?? FAINT),
  };
}

export function groundAt(ut: number, glasses: boolean): GroundReading {
  const { axes, basis } = standAt(ut);
  const look = lookAt('aug2', 'tarifa', ut);
  return {
    look,
    shadow: shadowAt('aug2', ut),
    stand: groundPoint(axes, PLACES.tarifa),
    basis,
    bodies: SKY_BODY_IDS.map((id) => bodyAt(id, basis, ut)),
    lamp: inTheDark(ut, LAMP),
    brightness: brightnessFor(look.left),
    glasses,
  };
}
