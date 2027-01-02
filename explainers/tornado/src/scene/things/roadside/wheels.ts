import { CylinderGeometry, LatheGeometry, Vector2 } from 'three';
import type { Coat, Solid } from '../solid';

const TYRE: Coat = { color: '#1a1a1b', gloss: 0.03 };
const RIM: Coat = { color: '#aeb0b0', gloss: 0.6 };
const WELL: Coat = { color: '#2b2c2e', gloss: 0.1 };
const AROUND = 26;
const SPOKES = 6;
const TREAD: readonly (readonly [radius: number, out: number])[] = [
  [0.62, 0.42],
  [0.66, 0.5],
  [0.86, 0.52],
  [0.96, 0.46],
  [1, 0.32],
  [1, -0.32],
  [0.96, -0.46],
  [0.86, -0.52],
  [0.6, -0.5],
];
const DISH: readonly (readonly [radius: number, out: number])[] = [
  [0, 0.3],
  [0.2, 0.3],
  [0.52, 0.24],
  [0.58, 0.28],
];
const LIP: readonly (readonly [radius: number, out: number])[] = [
  [0.555, 0.26],
  [0.575, 0.47],
  [0.63, 0.49],
];

export function wheel(
  solid: Solid,
  [x, z]: readonly [x: number, z: number],
  radius: number,
  wide: number,
): void {
  const out = Math.sign(x);
  const across = [0, 0, (-out * Math.PI) / 2] as const;
  const turned = (profile: typeof TREAD, coat: Coat) =>
    solid.add(
      new LatheGeometry(
        [...profile].reverse().map(([share, aside]) => new Vector2(share * radius, aside * wide)),
        AROUND,
      ),
      coat,
      [x, radius, z],
      across,
    );
  turned(TREAD, TYRE);
  turned(DISH, WELL);
  turned(LIP, RIM);
  const face = x + out * wide * 0.36;
  for (let spoke = 0; spoke < SPOKES; spoke += 1) {
    const turn = (spoke / SPOKES) * 2 * Math.PI;
    const far = radius * 0.37;
    solid.box(
      [0.022, radius * 0.44, radius * 0.2],
      [face, radius + Math.cos(turn) * far, z + Math.sin(turn) * far],
      RIM,
      [turn, 0, 0],
    );
  }
  solid.add(
    new CylinderGeometry(radius * 0.13, radius * 0.19, wide * 0.16, AROUND / 2),
    RIM,
    [x + out * wide * 0.4, radius, z],
    across,
  );
}
