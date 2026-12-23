import { BoxGeometry, CylinderGeometry, Group } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { FULL_TURN } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import { TIP_POD } from '../../../model/layout';
import type { PartContext } from '../context';
import { CUTAWAY } from './constants';
import type { Finishes } from './finishes';
import { lathe, merge, tinted } from './shapes';

export interface InternalSet {
  readonly motor: BufferGeometry;
  readonly dark: BufferGeometry;
  readonly cooler: BufferGeometry;
}

const WINDINGS = 24;
const MAGNETS = 20;
const TONES = {
  copper: '#c8773a',
  core: '#4b5058',
  rotor: '#b9bec6',
  magnet: '#33363c',
} as const;
const ROTOR_CAN = { back: -0.17, front: -0.075, inner: 0.178, outer: 0.196, rim: 0.016 } as const;
const FLANGE = { back: -0.075, front: -0.062, inner: 0.05 } as const;
const CORE = { back: -0.155, front: -0.085, inner: 0.09, outer: 0.125 } as const;
const WINDING = { size: [0.1, 0.028, 0.026], radius: 0.142, axial: -0.12 } as const;
const MAGNET = { size: [0.064, 0.014, 0.03], radius: 0.178, axial: -0.122 } as const;
const SHAFT = { radius: 0.045, back: -0.2, front: -0.06 } as const;

function box(size: readonly [number, number, number], at: readonly [number, number, number]) {
  return new BoxGeometry(...size).translate(...at);
}

function band(back: number, front: number, inner: number, outer: number, s: number) {
  return lathe(
    [
      [back * s, inner * s],
      [back * s, outer * s],
      [front * s, outer * s],
      [front * s, inner * s],
      [back * s, inner * s],
    ],
    48,
  );
}

function around(
  count: number,
  part: { readonly size: readonly number[]; readonly radius: number; readonly axial: number },
  s: number,
): BufferGeometry[] {
  return Array.from({ length: count }, (_, i) =>
    box(
      [part.size[0] * s, part.size[1] * s, part.size[2] * s],
      [part.axial * s, part.radius * s, 0],
    ).rotateX((i / count) * FULL_TURN),
  );
}

function motor(s: number): BufferGeometry {
  return merge([
    ...[ROTOR_CAN.back, ROTOR_CAN.front - ROTOR_CAN.rim].map((from) =>
      tinted(band(from, from + ROTOR_CAN.rim, ROTOR_CAN.inner, ROTOR_CAN.outer, s), TONES.rotor),
    ),
    tinted(band(FLANGE.back, FLANGE.front, FLANGE.inner, ROTOR_CAN.outer, s), TONES.rotor),
    tinted(band(CORE.back, CORE.front, CORE.inner, CORE.outer, s), TONES.core),
    tinted(band(SHAFT.back, SHAFT.front, 0, SHAFT.radius, s), TONES.rotor),
    ...around(WINDINGS, WINDING, s).map((part) => tinted(part, TONES.copper)),
    ...around(MAGNETS, MAGNET, s).map((part) => tinted(part, TONES.magnet)),
  ]);
}

function electronics(scale: number): BufferGeometry {
  const s = scale;
  return merge([
    box([0.15 * s, 0.1 * s, 0.26 * s], [-0.29 * s, 0.06 * s, 0]),
    box([0.15 * s, 0.1 * s, 0.26 * s], [-0.29 * s, -0.06 * s, 0]),
    new CylinderGeometry(0.03 * s, 0.03 * s, 0.3 * s, 10).translate(-0.2 * s, 0, 0.1 * s),
  ]);
}

function cooler(scale: number): BufferGeometry {
  const s = scale;
  const depth = CUTAWAY.coolerLength * s;
  const centre = -0.48 * s;
  const fins = Array.from({ length: CUTAWAY.fins }, (_, i) => {
    const z = (-0.16 + (0.32 * i) / (CUTAWAY.fins - 1)) * s;
    return box([depth, 0.3 * s, 0.006], [centre, 0, z]);
  });
  return merge([
    box([depth * 1.06, 0.03 * s, 0.34 * s], [centre, 0.165 * s, 0]),
    box([depth * 1.06, 0.03 * s, 0.34 * s], [centre, -0.165 * s, 0]),
    ...fins,
  ]);
}

export function internalSet(radius: number): InternalSet {
  const scale = radius / TIP_POD.radius;
  return { motor: motor(scale), dark: electronics(scale), cooler: cooler(scale) };
}

export function internalsGroup(
  context: PartContext,
  finishes: Finishes,
  set: InternalSet,
  parts: readonly (keyof InternalSet)[],
): Group {
  const group = new Group();
  const finish = { motor: 'motor', dark: 'inverter', cooler: 'cooler' } as const;
  parts.forEach((part) => {
    const mesh: Mesh = meshOf(context, set[part], finishes.get(finish[part]));
    group.add(mesh);
  });
  group.visible = false;
  return group;
}
