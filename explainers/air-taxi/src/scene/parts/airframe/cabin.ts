import {
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Point } from '../../../ids';
import { bodySection } from './shape';
import { merged, placed, tinted } from './tint';

const SEATS: readonly Point[] = [
  [1.8, 0, -0.28],
  [0.95, 0, -0.3],
  [0.95, 0, 0.3],
  [0.05, 0, -0.3],
  [0.05, 0, 0.3],
];
const BACK_LEAN_RAD = 0.24;
const COLORS = {
  fabric: '#4f555d',
  shell: '#25282d',
  floor: '#34373c',
  panel: '#17191c',
  console: '#8a8883',
  lining: '#8f877b',
  stick: '#101114',
  suit: '#8b7d63',
  helmet: '#d4d6d8',
  visor: '#15181c',
  probe: '#2a2d31',
} as const;
const PILOT_Z = -0.28;
const CABIN_SHIFT_M = -0.25;
const LIMBS: readonly (readonly [Point, Point, number])[] = [
  [[1.66, -0.22, 0], [1.56, 0.16, 0], 0.15],
  [[1.7, -0.24, -0.1], [2.08, -0.2, -0.1], 0.075],
  [[1.7, -0.24, 0.1], [2.08, -0.2, 0.1], 0.075],
  [[2.08, -0.2, -0.1], [2.2, -0.52, -0.11], 0.058],
  [[2.08, -0.2, 0.1], [2.2, -0.52, 0.11], 0.058],
  [[1.58, 0.12, -0.21], [1.74, -0.08, -0.22], 0.05],
  [[1.74, -0.08, -0.22], [1.86, -0.12, -0.2], 0.042],
  [[1.58, 0.12, 0.21], [1.76, -0.06, 0.24], 0.05],
  [[1.76, -0.06, 0.24], [1.92, -0.17, 0.26], 0.042],
];
const HEAD = { centre: [1.55, 0.4, 0] as Point, radius: 0.12, visor: [0.07, 0.05, 0.1] as Point };
const ANTENNA = { x: 1.45, height: 0.42, lean: 0.18, radius: 0.007 } as const;
const PROBE = { x: 2.5, around: 0.6, stalk: 0.06, tube: 0.1, radius: 0.009 } as const;
const UP = new Vector3(0, 1, 0);
const SCREEN_TILT_RAD = 0.3;
const SCREENS = [
  { z: -0.4, top: '#4d8fe0', bottom: '#8a5a32' },
  { z: -0.16, top: '#2a6d6a', bottom: '#1d3f5c' },
  { z: 0.1, top: '#3a4f78', bottom: '#20405e' },
] as const;
const SCREEN = { width: 0.21, height: 0.15, x: 2.205, y: -0.1 } as const;

function box(size: Point, centre: Point, color: string, turnZ = 0, radius = 0.035): BufferGeometry {
  const geometry = new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius);
  return tinted(placed(geometry, centre, turnZ), color);
}

function seat([x, , z]: Point): BufferGeometry[] {
  return [
    box([0.46, 0.1, 0.46], [x, -0.36, z], COLORS.fabric),
    box([0.1, 0.66, 0.46], [x - 0.27, 0.0, z], COLORS.fabric, BACK_LEAN_RAD),
    box([0.08, 0.15, 0.28], [x - 0.36, 0.4, z], COLORS.fabric, BACK_LEAN_RAD),
    box([0.34, 0.2, 0.34], [x - 0.02, -0.5, z], COLORS.shell),
  ];
}

function sidestick(): BufferGeometry[] {
  const stalk = new CylinderGeometry(0.014, 0.02, 0.14, 10);
  return [
    box([0.46, 0.2, 0.1], [1.78, -0.46, -0.02], COLORS.shell),
    tinted(placed(stalk, [1.92, -0.29, -0.02], -0.2), COLORS.stick),
    tinted(
      placed(new CapsuleGeometry(0.024, 0.06, 4, 10), [1.94, -0.19, -0.02], -0.2),
      COLORS.stick,
    ),
  ];
}

function limb(from: Point, to: Point, radius: number, color: string): BufferGeometry {
  const start = new Vector3(...from);
  const axis = new Vector3(...to).sub(start);
  const length = axis.length();
  const geometry = new CapsuleGeometry(radius, Math.max(length - radius, 0.01), 3, 10);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis.normalize()));
  return tinted(
    placed(geometry, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]),
    color,
  );
}

function pilot(): BufferGeometry[] {
  const shift = ([x, y, z]: Point): Point => [x, y, z + PILOT_Z];
  const visor = new SphereGeometry(1, 14, 10);
  visor.scale(...HEAD.visor);
  const [hx, hy, hz] = shift(HEAD.centre);
  return [
    ...LIMBS.map(([from, to, radius]) => limb(shift(from), shift(to), radius, COLORS.suit)),
    tinted(placed(new SphereGeometry(HEAD.radius, 16, 12), [hx, hy, hz]), COLORS.helmet),
    tinted(placed(visor, [hx + HEAD.radius * 0.55, hy - 0.01, hz]), COLORS.visor),
  ];
}

function antenna(): BufferGeometry {
  const { centre, halfHeight } = bodySection(ANTENNA.x);
  const base: Point = [ANTENNA.x, centre + halfHeight - 0.02, 0];
  const tip: Point = [
    ANTENNA.x - Math.sin(ANTENNA.lean) * ANTENNA.height,
    base[1] + Math.cos(ANTENNA.lean) * ANTENNA.height,
    0,
  ];
  return limb(base, tip, ANTENNA.radius, COLORS.probe);
}

function probes(): BufferGeometry[] {
  const { centre, halfHeight, halfWidth } = bodySection(PROBE.x);
  const angle = PROBE.around * Math.PI;
  const y = centre + halfHeight * Math.cos(angle) * 0.8;
  return [-1, 1].flatMap((side) => {
    const root: Point = [PROBE.x, y, side * (halfWidth * Math.sin(angle) - 0.02)];
    const elbow: Point = [PROBE.x, y, side * (Math.abs(root[2]) + PROBE.stalk)];
    const tip: Point = [PROBE.x + PROBE.tube, y, elbow[2]];
    return [
      limb(root, elbow, PROBE.radius, COLORS.probe),
      limb(elbow, tip, PROBE.radius, COLORS.probe),
    ];
  });
}

function bulkhead(): BufferGeometry {
  const disc = new CircleGeometry(1, 40);
  disc.scale(0.6, 0.66, 1);
  disc.rotateY(Math.PI / 2);
  return tinted(placed(disc, [-0.48, -0.06, 0]), COLORS.lining);
}

function interior(): BufferGeometry {
  const geometry = merged([
    ...SEATS.flatMap(seat),
    ...sidestick(),
    box([2.5, 0.03, 0.86], [0.78, -0.615, 0], COLORS.floor, 0, 0.01),
    box([0.42, 0.32, 0.36], [1.8, -0.44, 0.28], COLORS.console),
    box([0.15, 0.2, 0.8], [2.29, -0.12, 0], COLORS.panel),
    box([0.24, 0.035, 0.82], [2.3, 0.0, 0], COLORS.panel, 0, 0.012),
    bulkhead(),
    ...pilot(),
  ]);
  geometry.translate(CABIN_SHIFT_M, 0, 0);
  return geometry;
}

export function cabinGeometry(): BufferGeometry {
  return merged([interior(), antenna(), ...probes()]);
}

function screen({ z, top, bottom }: (typeof SCREENS)[number]): BufferGeometry {
  const geometry = tinted(new PlaneGeometry(SCREEN.width, SCREEN.height, 1, 2), bottom);
  const colors = geometry.getAttribute('color');
  const positions = geometry.getAttribute('position');
  const { r, g, b } = new Color(top);
  for (let i = 0; i < positions.count; i += 1) {
    if (positions.getY(i) > 0) colors.setXYZ(i, r, g, b);
  }
  geometry.rotateY(-Math.PI / 2);
  geometry.rotateZ(-SCREEN_TILT_RAD);
  return placed(geometry, [SCREEN.x, SCREEN.y, z]);
}

export function screenGeometry(): BufferGeometry {
  const geometry = merged(SCREENS.map(screen));
  geometry.translate(CABIN_SHIFT_M, 0, 0);
  return geometry;
}
