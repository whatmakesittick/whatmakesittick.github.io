import { CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, PlaneGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Point } from '../../../ids';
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
} as const;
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

function bulkhead(): BufferGeometry {
  const disc = new CircleGeometry(1, 40);
  disc.scale(0.6, 0.66, 1);
  disc.rotateY(Math.PI / 2);
  return tinted(placed(disc, [-0.48, -0.06, 0]), COLORS.lining);
}

export function cabinGeometry(): BufferGeometry {
  return merged([
    ...SEATS.flatMap(seat),
    ...sidestick(),
    box([2.5, 0.03, 0.86], [0.78, -0.615, 0], COLORS.floor, 0, 0.01),
    box([0.42, 0.32, 0.36], [1.8, -0.44, 0.28], COLORS.console),
    box([0.15, 0.2, 0.8], [2.29, -0.12, 0], COLORS.panel),
    box([0.24, 0.035, 0.82], [2.3, 0.0, 0], COLORS.panel, 0, 0.012),
    bulkhead(),
  ]);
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
  return merged(SCREENS.map(screen));
}
