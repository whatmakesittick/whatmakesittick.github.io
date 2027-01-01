import { CylinderGeometry } from 'three';
import type { Coat, Solid } from '../solid';

const TYRE: Coat = { color: '#1b1b1c', gloss: 0.02 };
const RIM: Coat = { color: '#a9abab', gloss: 0.5 };
const HUB: Coat = { color: '#4d4e50', gloss: 0.3 };
const SIDES = 20;

export function wheel(
  solid: Solid,
  [x, z]: readonly [x: number, z: number],
  radius: number,
  wide: number,
): void {
  const across = [0, 0, Math.PI / 2] as const;
  const out = Math.sign(x);
  solid.add(new CylinderGeometry(radius, radius, wide, SIDES), TYRE, [x, radius, z], across);
  solid.add(
    new CylinderGeometry(radius * 0.64, radius * 0.64, 0.02, SIDES),
    RIM,
    [x + out * (wide / 2 + 0.006), radius, z],
    across,
  );
  solid.add(
    new CylinderGeometry(radius * 0.24, radius * 0.3, 0.05, SIDES / 2),
    HUB,
    [x + out * (wide / 2 + 0.03), radius, z],
    across,
  );
}
