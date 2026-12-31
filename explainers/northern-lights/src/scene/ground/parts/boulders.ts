import { Matrix4 } from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import type { Spot } from '../constants';
import { SKINS } from '../finishes';
import type { Noise } from '../geometry/noise';
import type { Point, Solids } from '../geometry/solids';
import { flatAt } from '../geometry/relief';
import type { Relief } from '../geometry/relief';

interface Boulder extends Spot {
  readonly size: number;
}

const NEAR: readonly Boulder[] = [
  { azimuthDeg: 45, metres: 12.5, size: 0.5 },
  { azimuthDeg: 49, metres: 10.8, size: 0.34 },
  { azimuthDeg: 56, metres: 9.4, size: 0.72 },
  { azimuthDeg: 62.5, metres: 8.8, size: 0.44 },
  { azimuthDeg: 338, metres: 40, size: 1.1 },
  { azimuthDeg: 1.5, metres: 49, size: 0.9 },
  { azimuthDeg: 341, metres: 38.5, size: 0.6 },
  { azimuthDeg: 357.5, metres: 43, size: 0.55 },
];
const FAR = { count: 26, from: 292, spread: 110 } as const;
const RINGS = [0, 0.2, 0.45, 0.68, 0.86, 0.97, 1] as const;
const SIDES = { near: 20, far: 7 } as const;
const SEED = 77;

function stone(solids: Solids, noise: Noise, size: number, sides: number, seed: number): void {
  const rings = RINGS.map((share): Point[] => {
    const y = Math.sin((share * Math.PI) / 2);
    const out = Math.max(Math.cos((share * Math.PI) / 2), 0.03) ** 0.62;
    return Array.from({ length: sides }, (_, side) => {
      const turn = (-FULL_TURN * side) / sides;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const rough = 1 + 0.6 * noise.at(cos * 7 + seed * 7 + y * 6, sin * 7 + seed * 3 - y * 5);
      return [
        cos * out * rough * size * 1.12,
        (y * rough - 0.22) * size * 0.86,
        sin * out * rough * size,
      ];
    });
  });
  solids.loft(rings, SKINS.rock);
}

export function addBoulders(solids: Solids, noise: Noise, { height }: Relief): void {
  const random = seededRandom(SEED);
  const far = Array.from({ length: FAR.count }, (): Boulder => ({
    azimuthDeg: -70 + 180 * random(),
    metres: FAR.from + FAR.spread * random(),
    size: 0.8 + 1.6 * random(),
  }));
  [...NEAR, ...far].forEach((boulder, index) => {
    const [x, z] = flatAt(boulder);
    solids.from(new Matrix4().makeRotationY(random() * FULL_TURN).setPosition(x, height(x, z), z));
    stone(solids, noise, boulder.size, index < NEAR.length ? SIDES.near : SIDES.far, index);
  });
}
