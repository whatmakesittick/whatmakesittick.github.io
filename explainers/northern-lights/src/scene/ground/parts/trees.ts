import { BufferAttribute, BufferGeometry } from 'three';
import { toRadians, wrapAngle } from '@core/math';
import { seededRandom } from '@core/random';
import type { Spot } from '../constants';
import { flatAt } from '../geometry/relief';
import type { Relief } from '../geometry/relief';

export interface Tree extends Spot {
  readonly high: number;
}

const NEAR: readonly Tree[] = [
  { azimuthDeg: 60, metres: 11, high: 7 },
  { azimuthDeg: 70, metres: 13, high: 7.8 },
  { azimuthDeg: 65, metres: 16, high: 4.4 },
  { azimuthDeg: 54.5, metres: 15.5, high: 3.1 },
  { azimuthDeg: 57, metres: 19, high: 4.4 },
  { azimuthDeg: 78, metres: 11, high: 4.2 },
  { azimuthDeg: 84, metres: 14, high: 6.9 },
  { azimuthDeg: 342.5, metres: 53, high: 7.6 },
  { azimuthDeg: 345, metres: 58, high: 5.2 },
  { azimuthDeg: 340.3, metres: 49, high: 4.1 },
  { azimuthDeg: 334, metres: 56, high: 8 },
  { azimuthDeg: 332.4, metres: 50, high: 4.6 },
  { azimuthDeg: 327, metres: 62, high: 7.8 },
  { azimuthDeg: 324, metres: 55, high: 3.6 },
  { azimuthDeg: 336.5, metres: 66, high: 7.2 },
  { azimuthDeg: 358.5, metres: 60, high: 6.8 },
  { azimuthDeg: 1.8, metres: 66, high: 3.2 },
  { azimuthDeg: 4.4, metres: 71, high: 6.4 },
  { azimuthDeg: 355.5, metres: 68, high: 7.8 },
  { azimuthDeg: 6.2, metres: 78, high: 3 },
];
const FAR = { count: 760, clumps: 60, from: 4, spread: 120, narrow: 9, loose: 0.3 } as const;
const BEHIND = { count: 26, from: 120, spread: 160, near: 22, deep: 45 } as const;
const HALF_WIDE = 0.33;
const SEED = 1906;

export function forest({ inland, shoreAt }: Relief): Tree[] {
  const random = seededRandom(SEED);
  const clumps = Array.from({ length: FAR.clumps }, () => 360 * random());
  const far = Array.from({ length: FAR.count }, (): Tree => {
    const clump = clumps[Math.floor(random() * clumps.length)];
    const loose = random() < FAR.loose;
    const aside = FAR.narrow * (random() + random() - 1);
    const azimuthDeg = loose ? 360 * random() : clump + aside;
    return {
      azimuthDeg,
      metres: shoreAt(wrapAngle(toRadians(azimuthDeg))) + FAR.from + FAR.spread * random() ** 1.6,
      high: 3.4 + 4.6 * random(),
    };
  });
  const behind = Array.from({ length: BEHIND.count }, (): Tree => ({
    azimuthDeg: BEHIND.from + BEHIND.spread * random(),
    metres: BEHIND.near + BEHIND.deep * random(),
    high: 3.5 + 4.5 * random(),
  }));
  return [...NEAR, ...far, ...behind].filter((tree) => inland(...flatAt(tree)) > 0.4);
}

export function treeCards(trees: readonly Tree[], { height }: Relief): BufferGeometry {
  const places = new Float32Array(trees.length * 12);
  const cards = new Float32Array(trees.length * 16);
  const faces: number[] = [];
  const farFirst = trees.toSorted((one, other) => one.metres - other.metres);
  farFirst.forEach((tree, index) => {
    const [x, z] = flatAt(tree);
    const [right, back] = [-z / tree.metres, x / tree.metres];
    const base = height(x, z) - 0.12;
    const seed = 1 + ((index * 7.31) % 61);
    [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ].forEach(([side, up], corner) => {
      const across = side * HALF_WIDE * tree.high;
      places.set(
        [x + right * across, base + up * tree.high, z + back * across],
        index * 12 + corner * 3,
      );
      cards.set([side * HALF_WIDE, up, seed, 1], index * 16 + corner * 4);
    });
    const at = index * 4;
    faces.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('aCard', new BufferAttribute(cards, 4));
  geometry.setIndex(faces);
  return geometry;
}
