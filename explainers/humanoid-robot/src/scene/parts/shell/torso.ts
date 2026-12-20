import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from './loft';
import type { Ring } from './loft';

const WALL = 0.006;
const BEVEL = 0.0025;
const AROUND = 72;

export const CHEST = { lower: 0.136, top: 0.448, frontY: 0.3, frontZ: 0.13 } as const;

const CHEST_RINGS: readonly Ring[] = [
  { y: CHEST.lower, rx: 0.14, rz: 0.11, cz: 0.008, power: 3.4 },
  { y: 0.2, rx: 0.149, rz: 0.12, cz: 0.01, power: 3.8 },
  { y: 0.3, rx: 0.156, rz: 0.121, cz: 0.008, power: 3.8 },
  { y: 0.4, rx: 0.16, rz: 0.116, cz: 0.004, power: 3.8 },
  { y: 0.432, rx: 0.157, rz: 0.11, cz: 0.002, power: 3.6 },
  { y: CHEST.top, rx: 0.146, rz: 0.1, cz: 0, power: 3.4 },
];

const YOKE_RINGS: readonly Ring[] = [
  { y: 0.3, rx: 0.162, rz: 0.127, cz: 0.008, power: 3.8 },
  { y: 0.4, rx: 0.166, rz: 0.122, cz: 0.004, power: 3.8 },
  { y: 0.434, rx: 0.163, rz: 0.116, cz: 0.002, power: 3.6 },
  { y: 0.452, rx: 0.145, rz: 0.104, cz: 0, power: 3.2 },
  { y: 0.466, rx: 0.104, rz: 0.08, cz: -0.006, power: 2.6 },
  { y: 0.482, rx: 0.07, rz: 0.06, cz: -0.01, power: 2.2 },
  { y: 0.5, rx: 0.05, rz: 0.046, cz: -0.012 },
];

const YOKE = { front: 0.43, backDrop: 0.012 } as const;

const BELLY_RINGS: readonly Ring[] = [
  { y: 0.066, rx: 0.09, rz: 0.07, cz: 0.004, power: 2.6 },
  { y: 0.078, rx: 0.122, rz: 0.092, cz: 0.006, power: 3 },
  { y: 0.105, rx: 0.136, rz: 0.104, cz: 0.007, power: 3.4 },
  { y: 0.15, rx: 0.138, rz: 0.106, cz: 0.008, power: 3.4 },
];

const WAIST_RINGS: readonly Ring[] = [
  { y: 0.074, rx: 0.07, rz: 0.064, power: 2.4 },
  { y: 0.1, rx: 0.076, rz: 0.069, power: 2.4 },
  { y: 0.122, rx: 0.07, rz: 0.064, power: 2.4 },
];

const PELVIS_RINGS: readonly Ring[] = [
  { y: -0.07, rx: 0, rz: 0, cz: -0.004 },
  { y: -0.064, rx: 0.03, rz: 0.046, cz: -0.004, power: 2.6 },
  { y: -0.035, rx: 0.052, rz: 0.07, cz: 0, power: 3 },
  { y: 0.0, rx: 0.084, rz: 0.084, cz: 0.004, power: 3.4 },
  { y: 0.04, rx: 0.126, rz: 0.092, cz: 0.004, power: 3.8 },
  { y: 0.07, rx: 0.122, rz: 0.088, cz: 0.002, power: 3.6 },
  { y: 0.084, rx: 0.07, rz: 0.064, power: 2.4 },
];

function yokeBottom(angle: number): number {
  const back = Math.max(0, -Math.cos(angle));
  return YOKE.front - YOKE.backDrop * back * back;
}

export function chestWhiteGeometry(): BufferGeometry {
  return loft({ rings: CHEST_RINGS, rows: 24, columns: AROUND, wall: WALL, bevel: BEVEL });
}

export function chestBlackGeometry(): BufferGeometry {
  const yoke = loft({
    rings: YOKE_RINGS,
    rows: 24,
    columns: AROUND,
    wall: WALL,
    bevel: BEVEL,
    bottom: yokeBottom,
  });
  const belly = loft({ rings: BELLY_RINGS, rows: 12, columns: AROUND, wall: WALL, bevel: BEVEL });
  const merged = mergeGeometries([yoke, belly]);
  yoke.dispose();
  belly.dispose();
  return merged;
}

export function pelvisGeometry(): BufferGeometry {
  const waist = loft({ rings: WAIST_RINGS, rows: 6, columns: 48, wall: 0.005, bevel: 0.002 });
  const cover = loft({ rings: PELVIS_RINGS, rows: 28, columns: AROUND });
  const merged = mergeGeometries([waist, cover]);
  waist.dispose();
  cover.dispose();
  return merged;
}
