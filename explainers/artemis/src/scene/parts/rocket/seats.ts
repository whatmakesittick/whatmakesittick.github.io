import type { BufferGeometry } from 'three';
import { SphereGeometry } from 'three';
import { CABIN } from '../../../model/scale';
import { ROCKET } from '../../../theme';
import { CABIN_CUT } from '../../constants';
import { edges, gridded, inset, plain } from '../../geometry/interior';
import { box, joined, lathe, rod, tinted } from '../../geometry/solids';
import type { Profile } from '../../geometry/solids';
import type { Point } from '../../../ids';

const WALL = 0.13;
const TURNED = 0.95;
const FLOOR = CABIN.span[0] + 0.42;
const TONES = {
  wall: '#cfd0cb',
  floor: '#7f8489',
  seat: '#3c4148',
  suit: '#e8661f',
  suitDark: '#b94a12',
  helmet: '#f2f1ec',
  visor: '#1b2430',
  desk: '#23272d',
  screen: '#7fd0ff',
  bag: '#d8d2c2',
} as const;

const PLACES: readonly Point[] = [
  [-0.62, FLOOR + 0.34, 0.62],
  [0.62, FLOOR + 0.34, 0.62],
  [-0.62, FLOOR + 1.02, -0.5],
  [0.62, FLOOR + 1.02, -0.5],
];

function ball(at: Point, radius: number): BufferGeometry {
  return new SphereGeometry(radius, 14, 10).translate(...at);
}

function travellerAt([x, y, z]: Point): readonly BufferGeometry[] {
  const part = (geometry: BufferGeometry, color: string) => tinted(geometry, color);
  return [
    part(box([x, y - 0.13, z - 0.1], [0.56, 0.09, 1.25]), TONES.seat),
    part(box([x, y + 0.12, z + 0.62], [0.5, 0.5, 0.08]), TONES.seat),
    part(rod([x, y + 0.08, z - 0.3], [x, y + 0.08, z + 0.32], 0.2, 12, 0.18), TONES.suit),
    part(ball([x, y + 0.1, z - 0.58], 0.19), TONES.helmet),
    part(ball([x, y + 0.17, z - 0.57], 0.145), TONES.visor),
    ...[-0.1, 0.1].flatMap((aside) => [
      part(
        rod([x + aside, y + 0.08, z + 0.3], [x + aside, y + 0.5, z + 0.5], 0.095, 8, 0.08),
        TONES.suit,
      ),
      part(
        rod([x + aside, y + 0.5, z + 0.5], [x + aside, y + 0.2, z + 0.86], 0.08, 8, 0.07),
        TONES.suitDark,
      ),
    ]),
    ...[-0.25, 0.25].map((aside) =>
      part(
        rod([x + aside, y + 0.12, z - 0.22], [x + aside * 0.8, y + 0.34, z + 0.2], 0.065, 8),
        TONES.suitDark,
      ),
    ),
  ];
}

export function cabinInside(skin: Profile): BufferGeometry {
  const inner = inset(skin, WALL);
  const furniture = [
    tinted(
      lathe([
        [FLOOR - 0.03, CABIN.bottomRadius - 0.12],
        [FLOOR, 0],
      ]),
      TONES.floor,
    ),
    tinted(box([0, FLOOR + 1.95, 0.1], [1.7, 0.1, 0.7]), TONES.desk),
    ...[-0.5, 0, 0.5].map((x) =>
      tinted(box([x, FLOOR + 1.87, 0.12], [0.4, 0.06, 0.42]), TONES.screen),
    ),
    tinted(box([0, FLOOR + 1.75, 0.47], [1.7, 0.28, 0.06]), TONES.desk),
    ...[-0.5, 0, 0.5].map((x) =>
      tinted(box([x, FLOOR + 1.75, 0.51], [0.42, 0.2, 0.02]), TONES.screen),
    ),
    ...[-1.5, 1.5].map((x) => tinted(box([x, FLOOR + 0.25, -0.6], [0.5, 0.5, 0.9]), TONES.bag)),
    ...PLACES.flatMap(travellerAt),
  ].map((part) => plain(part).rotateY(TURNED));
  return joined([
    gridded(inner, CABIN_CUT, TONES.wall),
    edges(skin, inner, CABIN_CUT, ROCKET.cutEdge),
    ...furniture,
  ]);
}

export function coverInside(shell: Profile): BufferGeometry {
  const inner = inset(shell, 0.1);
  return joined([
    gridded(inner, CABIN_CUT, TONES.wall),
    edges(shell, inner, CABIN_CUT, ROCKET.cutEdge),
  ]);
}
