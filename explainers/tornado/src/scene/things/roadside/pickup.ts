import { TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { lerp } from '@core/math';
import type { Point } from '../../../ids';
import { Solid } from '../solid';
import type { Coat } from '../solid';
import { wheel } from './wheels';

const GLASS: Coat = { color: '#0b0f12', gloss: 1 };
const CHROME: Coat = { color: '#a9abab', gloss: 0.8 };
const DARK: Coat = { color: '#1d1e20', gloss: 0.1 };
const BLACK: Coat = { color: '#08090a' };
const LAMP: Coat = { color: '#b9bdbd', gloss: 1 };
const TAIL: Coat = { color: '#7c1612', gloss: 0.8 };
const SIDES = [-1, 1] as const;
const AXLES = { front: 1.72, rear: -1.68 } as const;
const WHEEL = { radius: 0.4, wide: 0.27, out: 0.885 } as const;
const ARCH = { radius: 0.49, up: 0.42 } as const;
const SQUARE = 7;
const BODY_HEART: Point = [0, 0.8, 0];
const CABIN_HEART: Point = [0, 1.45, 0];

type Row = readonly [at: number, ...values: number[]];

function along(rows: readonly Row[], at: number, value: number): number {
  const next = rows.findIndex((row) => row[0] >= at);
  if (next < 0) return rows[rows.length - 1][value];
  if (next === 0) return rows[0][value];
  const [low, high] = [rows[next - 1], rows[next]];
  return lerp(low[value], high[value], (at - low[0]) / (high[0] - low[0]));
}

const SECTION: readonly (readonly [out: number, up: number])[] = [
  [0, 0.34],
  [0.84, 0.36],
  [0.91, 0.42],
  [0.955, 0.56],
  [0.985, 0.74],
  [0.99, 0.9],
  [0.972, 1.0],
  [0.935, 1.1],
  [0.88, 1.15],
  [0.76, 1.172],
  [0.45, 1.19],
  [0, 1.2],
];
const SHOULDER_M = 0.9;
const LENGTHWISE: readonly Row[] = [
  [-2.82, 0.965, 0.95],
  [-2.78, 0.99, 0.985],
  [-2.4, 1, 1],
  [1.2, 1, 1],
  [1.9, 0.995, 0.97],
  [2.4, 0.975, 0.91],
  [2.66, 0.945, 0.83],
  [2.76, 0.9, 0.7],
  [2.8, 0.82, 0.45],
];

function body(solid: Solid, paint: Coat): void {
  const half = LENGTHWISE.map(([z, wide, high]): Point[] =>
    SECTION.map(([out, up]) => [
      out * wide,
      up > SHOULDER_M ? SHOULDER_M + (up - SHOULDER_M) * high : up,
      z,
    ]),
  );
  const ring = half.map((points): Point[] => [
    ...points,
    ...points
      .slice(1, -1)
      .reverse()
      .map(([x, y, z]): Point => [-x, y, z]),
  ]);
  solid.skin(ring, paint, { around: BODY_HEART, closed: true });
}

const CABIN: readonly Row[] = [
  [1.12, 0.9, 1.34, -1.02],
  [1.2, 0.895, 1.27, -1.0],
  [1.5, 0.835, 0.93, -0.94],
  [1.74, 0.765, 0.62, -0.88],
  [1.83, 0.72, 0.46, -0.82],
  [1.88, 0.62, 0.3, -0.7],
  [1.905, 0.4, 0.02, -0.5],
];

function onCabin(side: 'x' | 'z', out: 1 | -1, share: number, y: number, off: number): Point {
  const wide = along(CABIN, y, 1);
  const [front, rear] = [along(CABIN, y, 2), along(CABIN, y, 3)];
  const [middle, deep] = [(front + rear) / 2, (front - rear) / 2];
  const round = (1 - Math.abs(share) ** SQUARE) ** (1 / SQUARE);
  return side === 'x'
    ? [out * (wide * round + off), y, middle + deep * share]
    : [wide * share, y, middle + out * (deep * round + off)];
}

function cabin(solid: Solid, paint: Coat): void {
  const sides = 44;
  const rings = CABIN.map(([y, wide, front, rear]) =>
    Array.from({ length: sides }, (_, n): Point => {
      const turn = (n / sides) * Math.PI * 2;
      const pull = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / SQUARE);
      return [
        wide * pull(Math.cos(turn)),
        y,
        (front + rear) / 2 + ((front - rear) / 2) * pull(Math.sin(turn)),
      ];
    }),
  );
  solid.skin(rings, paint, { around: CABIN_HEART, closed: true });
}

function pane(
  solid: Solid,
  side: 'x' | 'z',
  out: 1 | -1,
  [from, to]: readonly [number, number],
  [low, high]: readonly [number, number],
): void {
  const steps = 8;
  const rows = [0, 1, 2, 3].map((row) =>
    Array.from({ length: steps + 1 }, (_, n) =>
      onCabin(side, out, lerp(from, to, n / steps), lerp(low, high, row / 3), 0.007),
    ),
  );
  solid.skin(rows, GLASS, { around: CABIN_HEART });
}

export function pickup(color: string): BufferGeometry {
  const paint: Coat = { color, gloss: 0.7 };
  const solid = new Solid();
  body(solid, paint);
  cabin(solid, paint);
  solid.box([1.56, 0.02, 1.6], [0, 1.196, -1.92], BLACK);
  pane(solid, 'z', 1, [-0.86, 0.86], [1.2, 1.76]);
  pane(solid, 'z', -1, [-0.82, 0.82], [1.3, 1.7]);
  SIDES.forEach((east) => {
    pane(solid, 'x', east, [-0.02, 0.72], [1.24, 1.73]);
    pane(solid, 'x', east, [-0.76, -0.1], [1.24, 1.73]);
    [0.98, -0.03, -1].forEach((z) =>
      solid.box([0.012, 0.56, 0.012], [east * 0.982, 0.82, z], BLACK),
    );
    solid.box([0.012, 0.012, 1.98], [east * 0.965, 0.52, -0.01], BLACK);
    solid.box([0.03, 0.035, 0.17], [east * 0.99, 0.97, 0.14], CHROME);
    solid.box([0.03, 0.035, 0.17], [east * 0.99, 0.97, -0.84], CHROME);
    solid.box([0.19, 0.17, 0.09], [east * 1.06, 1.27, 0.98], DARK, [0, east * 0.2, 0]);
    solid.box([0.4, 0.17, 0.12], [east * 0.66, 0.87, 2.74], LAMP, [0, east * 0.16, 0]);
    solid.box([0.1, 0.34, 0.06], [east * 0.89, 0.92, -2.8], TAIL);
    solid.box([0.07, 0.05, 1.72], [east * 0.86, 1.19, -1.9], DARK);
    [AXLES.front, AXLES.rear].forEach((z) => {
      solid.tube([ARCH.radius, ARCH.radius], 0.02, [east * 0.975, ARCH.up, z], BLACK, {
        turn: [0, 0, Math.PI / 2],
        sides: 28,
      });
      solid.add(
        new TorusGeometry(ARCH.radius, 0.022, 5, 20, Math.PI),
        paint,
        [east * 0.985, ARCH.up, z],
        [0, Math.PI / 2, 0],
      );
      wheel(solid, [east * WHEEL.out, z], WHEEL.radius, WHEEL.wide);
    });
  });
  solid.box([0.86, 0.2, 0.06], [0, 0.87, 2.79], BLACK);
  [0.8, 0.87, 0.94].forEach((y) => solid.box([0.86, 0.018, 0.02], [0, y, 2.83], CHROME));
  solid.box([1.84, 0.17, 0.14], [0, 0.56, 2.83], CHROME);
  solid.box([1.2, 0.1, 0.12], [0, 0.42, 2.78], DARK);
  solid.box([1.8, 0.16, 0.14], [0, 0.56, -2.87], CHROME);
  solid.box([0.34, 0.16, 0.02], [0, 0.72, -2.83], LAMP);
  solid.box([1.6, 0.2, 4.6], [0, 0.34, 0], BLACK);
  return solid.build();
}
