import { Matrix4 } from 'three';
import { toRadians } from '@core/math';
import { CABIN } from '../constants';
import { SKINS } from '../finishes';
import type { Point, Solids } from '../geometry/solids';
import { flatAt } from '../geometry/relief';
import type { Relief } from '../geometry/relief';

const WALL = { wide: 6.4, deep: 4.8, high: 2.45, log: 0.13 } as const;
const ROOF = { over: 0.55, rise: 1.55, thick: 0.1, snow: 0.34 } as const;
const PIPE = { x: 1.7, z: -0.7, radius: 0.11, top: 5.1 } as const;
const WINDOW = { x: 1.25, y: 1.05, wide: 0.95, high: 0.82 } as const;
const DOOR = { x: -1.15, wide: 0.92, high: 1.95 } as const;

const [halfWide, halfDeep] = [WALL.wide / 2, WALL.deep / 2];

export function cabinPlace({ height }: Relief): Matrix4 {
  const [x, z] = flatAt(CABIN);
  return new Matrix4()
    .makeRotationY(-toRadians(CABIN.azimuthDeg) + CABIN.turn)
    .setPosition(x, height(x, z) - 0.15, z);
}

export const PIPE_TOP: Point = [PIPE.x, PIPE.top, PIPE.z];
export const WINDOW_FRONT: Point = [WINDOW.x, 0, halfDeep + 2.6];

function walls(solids: Solids): void {
  const rows = Math.round(WALL.high / (WALL.log * 2));
  const jut = 0.22;
  for (let row = 0; row < rows; row += 1) {
    const y = WALL.log * (2 * row + 1);
    for (const side of [-1, 1]) {
      const z = side * halfDeep;
      solids.rod([-halfWide - jut, y, z], [halfWide + jut, y, z], WALL.log * 1.06, SKINS.log);
      const x = side * halfWide;
      const over = y + WALL.log;
      solids.rod([x, over, -halfDeep - jut], [x, over, halfDeep + jut], WALL.log * 1.06, SKINS.log);
    }
  }
}

function gables(solids: Solids): void {
  for (const side of [-1, 1]) {
    const x = side * halfWide;
    const corners: Point[] = [
      [x, WALL.high, side * halfDeep],
      [x, WALL.high, -side * halfDeep],
      [x, WALL.high + ROOF.rise, 0],
    ];
    solids.face(corners, SKINS.plank);
  }
}

function roof(solids: Solids): void {
  const [ridge, eaveZ] = [WALL.high + ROOF.rise + 0.05, halfDeep + ROOF.over];
  const eaveY = WALL.high - (ROOF.rise * ROOF.over) / halfDeep + 0.05;
  const x = halfWide + ROOF.over;
  for (const side of [-1, 1]) {
    const z = side * eaveZ;
    const under: Point[] = [
      [-x, eaveY, z],
      [x, eaveY, z],
      [x, ridge, 0],
      [-x, ridge, 0],
    ];
    solids.face(side > 0 ? under : under.toReversed(), SKINS.plank);
  }
  const slab = (lift: number, inset: number): Point[] => {
    const round = 0.12;
    const [low, high] = [eaveY + lift, ridge + lift * 0.8];
    const end = eaveZ - inset;
    return (
      [
        [low - round, end + round],
        [low, end],
        [high - 0.08, 0.35],
        [high, 0],
        [high - 0.08, -0.35],
        [low, -end],
        [low - round, -end - round],
      ] as const
    ).map(([y, z]) => [0, y, z] as const);
  };
  const [bottom, top] = [slab(0.02, 0), slab(ROOF.snow, 0.1)];
  for (let step = 1; step < top.length; step += 1) {
    const at = ([, y, z]: Point, side: number): Point => [side * (x + 0.05), y, z];
    solids.face(
      [at(top[step - 1], -1), at(top[step - 1], 1), at(top[step], 1), at(top[step], -1)],
      SKINS.snow,
    );
    for (const side of [-1, 1]) {
      const edge = [
        at(bottom[step - 1], side),
        at(bottom[step], side),
        at(top[step], side),
        at(top[step - 1], side),
      ];
      solids.face(side < 0 ? edge : edge.toReversed(), SKINS.snow);
    }
  }
  for (const side of [-1, 1]) {
    const z = side * (eaveZ + 0.1);
    solids.box([0, eaveY - 0.06, z], [2 * x + 0.1, ROOF.snow, 0.14], SKINS.snow);
  }
}

function openings(solids: Solids): void {
  const front = halfDeep + WALL.log;
  const { x, y, wide, high } = WINDOW;
  solids.box([x, y - 0.08, front], [wide + 0.2, high + 0.16, 0.08], SKINS.frame);
  const pane = front + 0.05;
  const gap = 0.05;
  for (const [side, row] of [
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ]) {
    const [from, to] = side < 0 ? [x - wide / 2, x - gap / 2] : [x + gap / 2, x + wide / 2];
    const low = y + (row * high) / 2 + (row * gap) / 2;
    const top = low + high / 2 - gap / 2;
    solids.face(
      [
        [from, low, pane],
        [to, low, pane],
        [to, top, pane],
        [from, top, pane],
      ],
      SKINS.window,
    );
  }
  solids.box([x, y - 0.14, front + 0.06], [wide + 0.26, 0.09, 0.16], SKINS.snow);
  solids.box([DOOR.x, 0.1, front - 0.02], [DOOR.wide, DOOR.high, 0.08], SKINS.plank);
}

export function addCabin(solids: Solids, relief: Relief): void {
  solids.from(cabinPlace(relief));
  walls(solids);
  gables(solids);
  roof(solids);
  openings(solids);
  const { x, z, radius, top } = PIPE;
  solids.rod([x, WALL.high, z], [x, top - 0.12, z], radius, SKINS.pipe);
  solids.rod([x, top - 0.1, z], [x, top, z], radius * 1.7, SKINS.pipe, radius * 0.4);
}
