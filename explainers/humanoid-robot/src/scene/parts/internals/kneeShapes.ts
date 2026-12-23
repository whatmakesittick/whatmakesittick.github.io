import { IcosahedronGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import type { Point } from '../../../ids';
import { FITTED_KNEE_RAD, kneeLinkage } from '../../../model/knee';
import {
  LINEAR,
  NUT_BORE,
  ROLLER_RADIUS,
  SCREW_HEAD_LENGTH,
  SCREW_RADIUS,
  housingGeometry,
  rodGeometry,
} from './actuatorShapes';
import type { Profile } from './shapes';
import { SHADE, block, circle, grooves, lathe, merged, plate, prepared, rod } from './shapes';

type Planar = readonly [number, number];

export const KNEE_ROD_LENGTH = 0.2;

const COUPLER_LENGTH = 0.0971;
const PLATE_RADIUS = 0.0085;
const PIN_HOLE = 0.003;
const ROCKER_GAP = 0.0105;
const COUPLER_GAP = 0.0175;
const INNER_SEGMENTS = 32;
const ROTOR_POLES = 8;
const NUT_STRIPES = 6;
const GROOVE_PITCH = 0.0025;
const NUT_TOP = -0.035;
const NUT_BOTTOM = -0.158;
const NUT_OUTER = 0.0166;
const ROLLER_LENGTH = 0.026;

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
        chain.length > 1 &&
        cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0
      )
        chain.pop();
      chain.push(point);
    });
    chain.pop();
    return chain;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

function pairOfPlates(centres: readonly Planar[], gap: number, thickness: number) {
  const ring = circle(PLATE_RADIUS, 14);
  const outline = hull(centres.flatMap(([a, b]) => ring.map(([x, y]): Planar => [a + x, b + y])));
  const holes = centres.map(([a, b]) => [a, b, PIN_HOLE] as const);
  return [-gap, gap].map((offset) => plate({ outline, holes, thickness, offset, bevel: 0.001 }));
}

function pinAt([z, y]: Planar, radius: number, length: number) {
  return rod(radius, length, [0, y, z], 'x', 12);
}

function linkagePlates(): [BufferGeometry, BufferGeometry] {
  const fitted = kneeLinkage(FITTED_KNEE_RAD);
  const relative = (point: Point): Planar => [
    point[2] - fitted.rockerPivot[2],
    point[1] - fitted.rockerPivot[1],
  ];
  const coupler = relative(fitted.couplerPin);
  const rodPin = relative(fitted.rodPin);
  const end: Planar = [0, -COUPLER_LENGTH];
  return [
    merged([
      ...pairOfPlates([[0, 0], coupler, rodPin], ROCKER_GAP, 0.005),
      pinAt(rodPin, 0.0052, 0.027),
      pinAt(coupler, PIN_HOLE, 0.042),
    ]),
    merged([...pairOfPlates([[0, 0], end], COUPLER_GAP, 0.004), pinAt(end, PIN_HOLE, 0.042)]),
  ];
}

function shadeByAngle(geometry: BufferGeometry, sectors: number, dark: number): BufferGeometry {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const angle = Math.atan2(z, x) + Math.PI;
    const shade = Math.floor((angle / FULL_TURN) * sectors) % 2 === 0 ? 1 : dark;
    for (let j = 0; j < 3; j += 1) color.setXYZ(i + j, shade, shade, shade);
  }
  return geometry;
}

function ring(inner: number, outer: number, top: number, bottom: number, shade?: number) {
  const profile: Profile = [
    [outer, bottom],
    [outer, top],
    [inner, top],
    [inner, bottom],
  ];
  return lathe(profile, INNER_SEGMENTS, shade);
}

function winding(top: number): BufferGeometry {
  const profile: Profile = [
    [0.0265, top - 0.006],
    [0.0272, top - 0.003],
    [0.0265, top],
    [0.0222, top],
    [0.0216, top - 0.003],
    [0.0222, top - 0.006],
  ];
  return lathe(profile, INNER_SEGMENTS);
}

function bearing(centre: number): BufferGeometry[] {
  return [
    ring(0.0238, 0.0285, centre + 0.0035, centre - 0.0035),
    ring(NUT_OUTER, 0.0206, centre + 0.0035, centre - 0.0035),
    ...circle(0.0222, 12).map(([x, z]) =>
      prepared(new IcosahedronGeometry(0.0021, 1)).translate(x, centre, z),
    ),
  ];
}

function nutGeometry(): BufferGeometry {
  const profile: Profile = [
    [NUT_OUTER, NUT_BOTTOM],
    [NUT_OUTER, NUT_TOP],
    ...grooves(NUT_BORE, -0.0011, NUT_TOP, NUT_BOTTOM, GROOVE_PITCH),
  ];
  const keys = circle(0.0156, 3).map(([x, z]) =>
    block([0.004, 0.003, 0.004], [x, NUT_TOP + 0.0015, z], 0.0008, SHADE.pocket),
  );
  return merged([shadeByAngle(lathe(profile, INNER_SEGMENTS * 2), NUT_STRIPES, 0.62), ...keys]);
}

function screwHeadGeometry(): BufferGeometry {
  const top = KNEE_ROD_LENGTH;
  const bottom = top - SCREW_HEAD_LENGTH;
  const profile: Profile = [
    [0, bottom],
    [SCREW_RADIUS - 0.0005, bottom],
    ...grooves(SCREW_RADIUS, 0.001, bottom + 0.004, top - 0.004, GROOVE_PITCH),
    [SCREW_RADIUS - 0.0005, top],
    [0, top],
  ];
  const carrier = (y: number) => ring(0.008, 0.0135, y + 0.0015, y - 0.0015, SHADE.pocket);
  return merged([lathe(profile, INNER_SEGMENTS), carrier(bottom + 0.002), carrier(top - 0.002)]);
}

function rollerGeometry(): BufferGeometry {
  const r = ROLLER_RADIUS;
  const half = ROLLER_LENGTH / 2;
  const profile: Profile = [
    [0, -half],
    [r * 0.7, -half],
    [r, -half + 0.002],
    ...grooves(r, 0.0007, -half + 0.004, half - 0.004, GROOVE_PITCH),
    [r, half - 0.002],
    [r * 0.7, half],
    [0, half],
  ];
  const teeth = (y: number) => rod(r * 1.05, 0.003, [0, y, 0], 'y', 9);
  const mark = block([0.0012, ROLLER_LENGTH * 0.7, 0.0016], [r, 0, 0], 0.0003, SHADE.dark);
  return merged([lathe(profile, 12), teeth(-half + 0.003), teeth(half - 0.003), mark]);
}

function* kneeShapes(): Generator<void, KneeShapes, void> {
  const size = LINEAR.linear8000;
  const housing = housingGeometry(size);
  const rodShape = rodGeometry(size, KNEE_ROD_LENGTH);
  yield;
  const stator = ring(0.0215, 0.0282, -0.05, -0.14);
  const windings = merged([winding(-0.044), winding(-0.14)]);
  const rotor = shadeByAngle(ring(NUT_OUTER, 0.0208, -0.051, -0.139), ROTOR_POLES, 0.45);
  const bearings = merged([...bearing(-0.036), ...bearing(-0.153)]);
  yield;
  const nut = nutGeometry();
  const screwHead = screwHeadGeometry();
  const roller = rollerGeometry();
  yield;
  const [rocker, coupler] = linkagePlates();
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
    rocker,
    coupler,
  };
}

const built = new WeakMap<object, KneeShapes>();

export function* sharedKneeShapes(owner: object): Generator<void, KneeShapes, void> {
  if (!built.has(owner)) built.set(owner, yield* kneeShapes());
  return built.get(owner)!;
}
