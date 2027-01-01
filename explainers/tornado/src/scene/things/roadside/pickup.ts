import type { BufferGeometry } from 'three';
import { Solid } from '../solid';
import type { Coat } from '../solid';
import { wheel } from './wheels';

const GLASS: Coat = { color: '#0b0f12', gloss: 1 };
const CHROME: Coat = { color: '#b4b6b6', gloss: 0.8 };
const DARK: Coat = { color: '#1d1e20', gloss: 0.1 };
const LIGHT: Coat = { color: '#d9dcdc', gloss: 1 };
const TAIL: Coat = { color: '#8c1712', gloss: 0.8 };
const SIDES = [-1, 1] as const;
const AXLES = { front: 1.72, rear: -1.68 } as const;
const WHEEL = { radius: 0.4, wide: 0.27 } as const;

function arch(middle: number, low: number): (readonly [number, number])[] {
  return [1, 0.75, 0.3, -0.3, -0.75, -1].map((share) => {
    const up = Math.sqrt(1 - share * share);
    return [middle + share * 0.5, low + up * 0.5] as const;
  });
}

export function pickup(color: string): BufferGeometry {
  const paint: Coat = { color, gloss: 0.75 };
  const solid = new Solid();
  const low = 0.42;
  const side: (readonly [number, number])[] = [
    [2.78, low],
    ...arch(AXLES.front, low),
    ...arch(AXLES.rear, low),
    [-2.8, low],
    [-2.82, 1.16],
    [0.95, 1.18],
    [2.5, 1.1],
    [2.78, 0.98],
  ];
  const round = (y: number) => 1 - 0.05 * Math.max(0, Math.abs(y - 0.85) / 0.4) ** 2;
  solid.slab(side, 1.98, paint, round);
  solid.box([1.62, 0.02, 1.62], [0, 1.172, -1.9], DARK);
  const cabin = (y: number) => 0.93 - Math.max(0, y - 1.16) * 0.2;
  solid.slab(
    [
      [-0.96, 1.16],
      [1.3, 1.16],
      [0.55, 1.83],
      [0.35, 1.87],
      [-0.72, 1.87],
      [-0.9, 1.8],
    ],
    1.98,
    paint,
    cabin,
  );
  const slant = Math.atan2(0.67, 0.75);
  solid.box([1.52, 0.85, 0.02], [0, 1.5, 0.945], GLASS, [slant - Math.PI / 2, 0, 0]);
  solid.box([1.5, 0.48, 0.02], [0, 1.52, -0.945], GLASS, [0.14, 0, 0]);
  SIDES.forEach((east) => {
    const lean = east * 0.2;
    solid.box([0.02, 0.46, 0.82], [east * 0.862, 1.5, 0.28], GLASS, [0, 0, lean]);
    solid.box([0.02, 0.46, 0.66], [east * 0.862, 1.5, -0.5], GLASS, [0, 0, lean]);
    solid.box([0.012, 0.66, 0.012], [east * 0.985, 0.82, 0.8], DARK);
    solid.box([0.012, 0.66, 0.012], [east * 0.985, 0.82, -0.14], DARK);
    solid.box([0.012, 0.66, 0.012], [east * 0.985, 0.82, -0.93], DARK);
    solid.box([0.03, 0.035, 0.18], [east * 0.99, 0.98, 0], CHROME);
    solid.box([0.2, 0.18, 0.1], [east * 1.1, 1.28, 0.95], DARK);
    solid.box([0.44, 0.2, 0.06], [east * 0.72, 0.89, 2.78], LIGHT);
    solid.box([0.16, 0.36, 0.05], [east * 0.86, 0.95, -2.82], TAIL);
    solid.box([0.06, 0.1, 1.85], [east * 0.93, 1.2, -1.88], DARK);
    wheel(solid, [east * 0.86, AXLES.front], WHEEL.radius, WHEEL.wide);
    wheel(solid, [east * 0.86, AXLES.rear], WHEEL.radius, WHEEL.wide);
  });
  solid.box([0.95, 0.24, 0.05], [0, 0.88, 2.79], DARK);
  solid.box([1.92, 0.2, 0.16], [0, 0.56, 2.84], CHROME);
  solid.box([1.84, 0.18, 0.16], [0, 0.56, -2.88], CHROME);
  solid.box([0.5, 0.14, 0.03], [0, 0.72, -2.84], LIGHT);
  solid.box([1.5, 0.3, 4.6], [0, 0.44, 0], DARK);
  return solid.build();
}
