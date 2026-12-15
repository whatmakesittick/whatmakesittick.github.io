import { ExtrudeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { toRadians } from '@core/math';
import { BOARD, RIDER } from '../../../model';
import { extrudeBevelled, fillet, lathe, planShape, roundedRectProfile, sweep } from './geometry';
import type { Plan, ProfilePoint, Vec3 } from './geometry';
import type { BoardKit } from './kit';

interface Arch {
  z: number;
  halfSpan: number;
  rise: number;
  base: number;
  halfWidth: number;
  tilt: number;
}

const { bindings, deck } = BOARD;
const SOLE = RIDER.soleY;
export const BINDING_LENGTH = bindings.length;
const HALF = BINDING_LENGTH / 2;
const along = (share: number) => share * HALF;
const PLATE = { halfX: 0.076, halfZ: HALF - 0.005, radius: 0.05, top: SOLE - 0.009 };
const PAD = { halfX: 0.063, halfZ: HALF - 0.018, radius: 0.045 };
const WALL = { x: 0.0735, thickness: 0.011 };
const CUP = { z: 0.05 - HALF, inner: 0.0675, outer: 0.079, top: SOLE + 0.075 };
const WALL_PROFILE: readonly Plan[] = [
  [CUP.z, PLATE.top - 0.004],
  [along(0.4), PLATE.top - 0.004],
  [along(0.4), SOLE + 0.01],
  [along(-0.07), SOLE + 0.062],
  [CUP.z, SOLE + 0.072],
];
const HIGH_BACK = {
  z: 0.06 - HALF,
  bottom: SOLE + 0.012,
  split: SOLE + 0.11,
  top: SOLE + 0.255,
  outer: 0.088,
  taper: 0.006,
  thickness: 0.011,
  trim: 0.38,
  lean: toRadians(14),
};
const ANKLE: Arch = {
  z: along(-0.17),
  halfSpan: 0.075,
  rise: 0.07,
  base: SOLE + 0.04,
  halfWidth: 0.022,
  tilt: toRadians(22),
};
const TOE: Arch = {
  z: along(0.75),
  halfSpan: 0.07,
  rise: 0.052,
  base: SOLE + 0.005,
  halfWidth: 0.016,
  tilt: toRadians(-8),
};
const STRAP_THICKNESS = 0.009;
const ARCH_STEPS = 16;
const ROUND = 20;
const BUCKLE = { size: [0.014, 0.03, 0.036] as const, radius: 0.003 };

export const BINDING_SPOTS = [
  { x: bindings.x, angle: toRadians(bindings.noseAngleDeg) },
  { x: -bindings.x, angle: toRadians(bindings.tailAngleDeg) },
] as const;

function roundedRect(halfX: number, halfZ: number, radius: number): Plan[] {
  return fillet(
    [
      [halfX, -halfZ],
      [halfX, halfZ],
      [-halfX, halfZ],
      [-halfX, -halfZ],
    ],
    radius,
    6,
  );
}

function sideWalls(): BufferGeometry[] {
  return [1, -1].map((side) => {
    const wall = new ExtrudeGeometry(planShape(WALL_PROFILE), {
      depth: WALL.thickness,
      bevelEnabled: false,
    });
    wall.rotateY(-Math.PI / 2);
    return wall.translate(side * WALL.x + WALL.thickness / 2, 0, 0);
  });
}

function band(inner: number, outer: number, bottom: number, top: number): ProfilePoint[] {
  return [
    [inner, bottom],
    [outer, bottom],
    [
      outer - HIGH_BACK.taper * ((top - HIGH_BACK.bottom) / (HIGH_BACK.top - HIGH_BACK.bottom)),
      top,
    ],
    [inner - HIGH_BACK.taper, top],
    [inner, bottom],
  ];
}

function highBack(bottom: number, top: number): BufferGeometry {
  const { outer, thickness, trim, z, lean } = HIGH_BACK;
  const shell = lathe(
    band(outer - thickness, outer, bottom, top),
    ROUND,
    Math.PI / 2 + trim,
    Math.PI - 2 * trim,
  );
  shell.translate(0, -HIGH_BACK.bottom, outer);
  shell.rotateX(lean);
  return shell.translate(0, HIGH_BACK.bottom, z - outer);
}

function heelCup(): BufferGeometry {
  const cup = lathe(
    [
      [CUP.inner, PLATE.top - 0.004],
      [CUP.outer, PLATE.top - 0.004],
      [CUP.outer, CUP.top],
      [CUP.inner, CUP.top],
      [CUP.inner, PLATE.top - 0.004],
    ],
    ROUND,
    Math.PI / 2,
    Math.PI,
  );
  return cup.translate(0, 0, CUP.z);
}

function strap(arch: Arch): BufferGeometry {
  const frames = Array.from({ length: ARCH_STEPS + 1 }, (_, step) => {
    const t = (Math.PI * step) / ARCH_STEPS;
    const cos = Math.cos(t);
    const sin = Math.sin(t);
    return {
      origin: new Vector3(arch.halfSpan * cos, arch.rise * sin, 0),
      across: new Vector3(cos / arch.halfSpan, sin / arch.rise, 0).normalize(),
      up: new Vector3(0, 0, 1),
    };
  });
  const profile = roundedRectProfile(0, STRAP_THICKNESS, -arch.halfWidth, arch.halfWidth, 0.003, 2);
  const geometry = sweep(frames, profile, false);
  geometry.rotateX(arch.tilt);
  return geometry.translate(0, arch.base, arch.z);
}

function buckles(): BufferGeometry[] {
  return [ANKLE, TOE].map((arch) => {
    const buckle = extrudeBevelled(
      planShape(roundedRect(BUCKLE.size[0] / 2, BUCKLE.size[2] / 2, BUCKLE.radius)),
      0,
      BUCKLE.size[1],
      { size: 0.0015, segments: 1 },
    );
    buckle.rotateX(arch.tilt);
    return buckle.translate(arch.halfSpan + STRAP_THICKNESS / 2, arch.base, arch.z);
  });
}

function placeBinding(geometry: BufferGeometry, spot: (typeof BINDING_SPOTS)[number]) {
  return geometry.rotateY(spot.angle).translate(spot.x, 0, 0);
}

export function bindingPoint(index: number, local: Vec3): Vec3 {
  const spot = BINDING_SPOTS[index];
  const point = new Vector3(...local).applyAxisAngle(new Vector3(0, 1, 0), spot.angle);
  return [point.x + spot.x, point.y, point.z];
}

export function buildBindings(kit: BoardKit): void {
  const { plastic, strap: strapLook, anodised } = kit.finishes;
  BINDING_SPOTS.forEach((spot) => {
    const place = (geometry: BufferGeometry) => placeBinding(geometry, spot);
    const plate = extrudeBevelled(
      planShape(roundedRect(PLATE.halfX, PLATE.halfZ, PLATE.radius)),
      deck.top,
      PLATE.top,
      { size: 0.004, segments: 2 },
    );
    const pad = extrudeBevelled(
      planShape(roundedRect(PAD.halfX, PAD.halfZ, PAD.radius)),
      PLATE.top - 0.002,
      SOLE,
      { size: 0.002, segments: 1 },
    );
    kit.add('bindings', plastic, ...[plate, ...sideWalls(), heelCup()].map(place));
    kit.add('bindings', plastic, place(highBack(HIGH_BACK.bottom, HIGH_BACK.split)));
    kit.add(
      'bindings',
      strapLook,
      ...[pad, highBack(HIGH_BACK.split, HIGH_BACK.top), strap(ANKLE), strap(TOE)].map(place),
    );
    kit.add('bindings', anodised, ...buckles().map(place));
  });
}
