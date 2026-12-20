import type { BufferGeometry } from 'three';
import type { Point } from '../../../ids';
import { FITTED_KNEE_RAD, kneeLinkage } from '../../../model/knee';
import {
  LINEAR,
  bearingGeometry,
  housingGeometry,
  nutGeometry,
  rodGeometry,
  rollerGeometry,
  rotorGeometry,
  screwHeadGeometry,
  statorGeometry,
  windingGeometry,
} from './actuatorShapes';
import { circle, merged, plate, rod } from './shapes';

type Planar = readonly [number, number];

export const KNEE_ROD_LENGTH = 0.2;
export const COUPLER_LENGTH = 0.0971;

const PLATE_RADIUS = 0.0085;
const PIN_HOLE = 0.003;
const ROCKER_GAP = 0.0105;
const COUPLER_GAP = 0.0175;

export interface KneeShapes {
  readonly housing: BufferGeometry;
  readonly rod: BufferGeometry;
  readonly stator: BufferGeometry;
  readonly windings: BufferGeometry;
  readonly rotor: BufferGeometry;
  readonly bearings: BufferGeometry;
  readonly nut: BufferGeometry;
  readonly screwHead: BufferGeometry;
  readonly roller: BufferGeometry;
  readonly rocker: BufferGeometry;
  readonly coupler: BufferGeometry;
}

function cross(o: Planar, a: Planar, b: Planar): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function hull(points: Planar[]): Planar[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Planar[]) => {
    const chain: Planar[] = [];
    list.forEach((point) => {
      while (
        chain.length >= 2 &&
        cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0
      ) {
        chain.pop();
      }
      chain.push(point);
    });
    chain.pop();
    return chain;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

function rounded(centres: readonly Planar[], radius: number): Planar[] {
  const ring = circle(radius, 14);
  return hull(centres.flatMap(([a, b]) => ring.map(([x, y]): Planar => [a + x, b + y])));
}

function pairOfPlates(centres: readonly Planar[], gap: number, thickness: number) {
  const outline = rounded(centres, PLATE_RADIUS);
  const holes = centres.map(([a, b]) => [a, b, PIN_HOLE] as const);
  return [-gap, gap].map((offset) => plate({ outline, holes, thickness, offset, bevel: 0.001 }));
}

function relative(point: Point, origin: Point): Planar {
  return [point[2] - origin[2], point[1] - origin[1]];
}

function pinAt([z, y]: Planar, radius: number, length: number) {
  return rod(radius, length, [0, y, z], 'x', 12);
}

export function rockerGeometry(): BufferGeometry {
  const fitted = kneeLinkage(FITTED_KNEE_RAD);
  const coupler = relative(fitted.couplerPin, fitted.rockerPivot);
  const rodPin = relative(fitted.rodPin, fitted.rockerPivot);
  return merged([
    ...pairOfPlates([[0, 0], coupler, rodPin], ROCKER_GAP, 0.005),
    pinAt(rodPin, 0.0052, 0.027),
    pinAt(coupler, PIN_HOLE, 0.042),
  ]);
}

export function couplerGeometry(): BufferGeometry {
  return merged([
    ...pairOfPlates(
      [
        [0, 0],
        [0, -COUPLER_LENGTH],
      ],
      COUPLER_GAP,
      0.004,
    ),
    pinAt([0, -COUPLER_LENGTH], PIN_HOLE, 0.042),
  ]);
}

const built = new WeakMap<object, KneeShapes>();

export function* sharedKneeShapes(owner: object): Generator<void, KneeShapes, void> {
  let shapes = built.get(owner);
  if (!shapes) {
    shapes = yield* kneeShapes();
    built.set(owner, shapes);
  }
  return shapes;
}

function* kneeShapes(): Generator<void, KneeShapes, void> {
  const size = LINEAR.linear8000;
  const housing = housingGeometry(size);
  const rodShape = rodGeometry(size, KNEE_ROD_LENGTH);
  yield;
  const stator = statorGeometry();
  const windings = windingGeometry();
  const rotor = rotorGeometry();
  const bearings = bearingGeometry();
  yield;
  const nut = nutGeometry();
  const screwHead = screwHeadGeometry(KNEE_ROD_LENGTH);
  const roller = rollerGeometry();
  yield;
  return {
    housing,
    rod: rodShape,
    stator,
    windings,
    rotor,
    bearings,
    nut,
    screwHead,
    roller,
    rocker: rockerGeometry(),
    coupler: couplerGeometry(),
  };
}
