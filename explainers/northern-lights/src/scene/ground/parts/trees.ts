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
  { azimuthDeg: 66, metres: 16, high: 8.2 },
  { azimuthDeg: 56.5, metres: 23, high: 4.6 },
  { azimuthDeg: 342.5, metres: 55, high: 6.6 },
  { azimuthDeg: 345, metres: 60, high: 4.2 },
  { azimuthDeg: 334, metres: 58, high: 7.4 },
  { azimuthDeg: 331.6, metres: 54, high: 4.2 },
  { azimuthDeg: 326, metres: 64, high: 6.8 },
  { azimuthDeg: 336.5, metres: 70, high: 5.4 },
  { azimuthDeg: 359.4, metres: 62, high: 6.2 },
  { azimuthDeg: 2.2, metres: 68, high: 3.4 },
  { azimuthDeg: 5.6, metres: 75, high: 5.6 },
];
const FAR = { count: 420, clumps: 44, from: 2, spread: 60, narrow: 9, loose: 0.3 } as const;
const BEHIND = { count: 26, from: 120, spread: 160, near: 22, deep: 45 } as const;
const HALF_WIDE = 0.3;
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
