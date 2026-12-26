import { CylinderGeometry, LatheGeometry, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { joined, painted, rod } from './build';

const TONES = {
  skin: '#b9c0c8',
  inside: '#6b5a42',
  rib: '#7d858f',
  bell: '#8a7462',
  scorched: '#3a3c42',
} as const;

const BELL: readonly (readonly [radius: number, y: number])[] = [
  [0.16, 0],
  [0.13, -0.12],
  [0.24, -0.3],
  [0.42, -0.6],
  [0.52, -0.92],
];

export function scrapGeometry(): BufferGeometry {
  const skin = (radius: number, from: number, turn: number, tall: number, color: string) =>
    painted(
      new CylinderGeometry(radius, radius, tall, 16, 1, true, from, turn).translate(0, tall / 2, 0),
      color,
    );
  const hoop = (y: number, turn: number) =>
    painted(
      new CylinderGeometry(0.75, 0.75, 0.05, 18, 1, true, 0.2, turn).translate(0, y, 0),
      TONES.rib,
    );
  const bell = new LatheGeometry(
    BELL.map(([radius, y]) => new Vector2(radius, y)),
    20,
  );
  return joined([
    painted(bell, TONES.bell),
    painted(new CylinderGeometry(0.72, 0.5, 0.16, 20).translate(0, 0.08, 0), TONES.scorched),
    skin(0.72, 0, 3.9, 0.55, TONES.skin),
    skin(0.72, 0.4, 2.3, 1.05, TONES.skin),
    skin(0.72, 0.9, 0.9, 1.5, TONES.skin),
    skin(0.68, 0.1, 3.6, 0.5, TONES.inside),
    hoop(0.3, 4.6),
    hoop(0.58, 3.4),
    hoop(0.96, 2.4),
    rod(TONES.rib, [-0.5, 0.1, -0.45], [-0.75, 1.25, -0.6], 0.03),
    rod(TONES.rib, [0.1, 0.1, -0.6], [-0.15, 0.95, -0.85], 0.03),
  ]);
}
