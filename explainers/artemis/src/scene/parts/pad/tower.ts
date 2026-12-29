import type { BufferGeometry } from 'three';
import type { Point } from '../../../ids';
import { GROUND_BELOW_ENGINES, LAUNCHER } from '../../../model/scale';
import { lathe, pipe, rod } from '../../geometry/solids';
import { Works, lattice } from './lattice';

const { tower, deck } = LAUNCHER;
const HALF = tower.side / 2;
const FRONT = tower.z + HALF;
const STEEL = '#8d9398';
const LIGHT_STEEL = '#aab0b4';

export const HINGE = { x: 5.2, z: FRONT + 0.4 } as const;

export function towerGeometry(): BufferGeometry {
  const works = new Works();
  const levels = Array.from(
    { length: Math.floor((tower.top - deck.top) / tower.floor) + 1 },
    (_, floor) => deck.top + floor * tower.floor,
  );
  const at: Point = [tower.x, 0, tower.z];
  lattice(works, {
    at,
    low: HALF - 0.4,
    high: HALF - 0.4,
    levels,
    leg: 0.8,
    brace: 0.34,
    color: STEEL,
    braceColor: LIGHT_STEEL,
  });
  levels.forEach((y, floor) => {
    works.box([tower.x, y, tower.z], [tower.side, 0.22, tower.side], '#4c5157');
    [-1, 1].forEach((side) => {
      [0.55, 1.1].forEach((rail) => {
        works.box([tower.x, y + rail, tower.z + side * HALF], [tower.side, 0.06, 0.06], '#c9cdd0');
        works.box([tower.x + side * HALF, y + rail, tower.z], [0.06, 0.06, tower.side], '#c9cdd0');
      });
    });
    if (floor % 2 === 0)
      works.box([tower.x + 2.6, y + 1.5, tower.z + 1.5], [2.2, 2.4, 1.6], '#7b8389');
    works.beam(
      [tower.x - 4.4, y, tower.z + 3.6],
      [tower.x + 0.4, y + tower.floor * 0.96, tower.z + 3.6],
      0.9,
      '#6a7076',
      0.16,
    );
  });
  const roof = tower.top;
  const mid = (deck.top + roof) / 2;
  works.box([tower.x - 3.2, mid, tower.z - 2.6], [3.6, roof - deck.top, 3.8], '#9ba1a5');
  works.box([tower.x + 1.4, mid, tower.z - 3.2], [2.6, roof - deck.top, 2.6], '#83898e');
  works.box([tower.x, roof - 9, tower.z - 5.9], [10.6, 17, 0.2], '#a4aab0');
  works.box([tower.x - 5.9, roof - 12, tower.z - 1], [0.2, 22, 8], '#9aa1a7');
  [0, 0.55, 1.15, 1.6, 2.2].forEach((step, index) =>
    works.add(
      rod(
        [tower.x - 6.3, deck.top, tower.z + 4.6 - step * 1.4],
        [tower.x - 6.3, roof - 22 + index * 3, tower.z + 4.6 - step * 1.4],
        index % 2 ? 0.2 : 0.28,
        8,
      ),
      index % 2 ? '#d8dadb' : '#bfc4c8',
    ),
  );
  works.box([tower.x, roof + 1.2, tower.z], [11, 2.4, 11], '#7d848a');
  works.beam(
    [tower.x + 1, roof + 2, tower.z + 2],
    [tower.x + 1, roof + 9, tower.z + 2],
    0.4,
    '#d9dcde',
  );
  works.beam(
    [tower.x - 3, roof + 2, tower.z - 3],
    [tower.x - 3, roof + 6, tower.z - 3],
    0.3,
    '#b24a3a',
  );
  [-1, 1].forEach((side) => {
    works.beam([side * 15, deck.top, tower.z - 2], [side * 5.6, 44, tower.z - 2], 0.9, STEEL);
    works.beam([side * 15, deck.top, tower.z + 3], [side * 5.6, 44, tower.z + 3], 0.9, STEEL);
    [18, 28, 36].forEach((y) => {
      const out = 15 - ((y - deck.top) / (44 - deck.top)) * 9.4;
      works.beam([side * out, y, tower.z - 2], [side * 5.6, y, tower.z - 2], 0.4, LIGHT_STEEL);
      works.beam([side * out, y, tower.z + 3], [side * 5.6, y, tower.z + 3], 0.4, LIGHT_STEEL);
      works.beam([side * out, y, tower.z - 2], [side * out, y, tower.z + 3], 0.4, LIGHT_STEEL);
    });
  });
  return works.build();
}

interface ArmPlan {
  readonly s: number;
  readonly reach: number;
  readonly tall: number;
  readonly room?: boolean;
}

const ARMS: readonly ArmPlan[] = [
  { s: 48.6, reach: 4.4, tall: 1.6 },
  { s: 62.6, reach: 4.4, tall: 1.6 },
  { s: 74.6, reach: 2.75, tall: 1.8 },
  { s: 80.6, reach: 2.85, tall: 1.6 },
  { s: 84.6, reach: 3, tall: 2.8, room: true },
];

export function armsGeometry(): BufferGeometry {
  const works = new Works();
  ARMS.forEach(({ s, reach, tall, room }) => {
    const y = s + GROUND_BELOW_ENGINES;
    const far = -reach - HINGE.z;
    const x = -HINGE.x;
    const wide = room ? 2.2 : 1.3;
    const bays = 4;
    for (let bay = 0; bay < bays; bay += 1) {
      const [near, next] = [(far * bay) / bays, (far * (bay + 1)) / bays];
      const slant = (z: number) => x * (z / far);
      [-1, 1].forEach((side) => {
        const at = (z: number, up: number): Point => [
          slant(z) + (side * wide) / 2,
          y + (up * tall) / 2,
          z,
        ];
        works.beam(at(near, 1), at(next, 1), 0.2, '#9aa0a5');
        works.beam(at(near, -1), at(next, -1), 0.2, '#9aa0a5');
        works.beam(at(near, -1), at(near, 1), 0.14, '#aab0b4');
        works.beam(at(near, bay % 2 ? 1 : -1), at(next, bay % 2 ? -1 : 1), 0.13, '#aab0b4');
      });
      works.beam(
        [slant(near), y - tall / 2, near],
        [slant(next), y - tall / 2, next],
        wide,
        '#5c6268',
        0.1,
      );
      if (room)
        works.beam(
          [slant(near), y + tall / 2, near],
          [slant(next), y + tall / 2, next],
          wide,
          '#c9cdd0',
          0.12,
        );
    }
    if (room) {
      works.box([x, y, far - 1.4], [3, 3, 2.8], '#d9dbda');
      works.box([x, y - 0.1, far - 2.83], [1.8, 2.4, 0.08], '#2f3439');
      [-0.9, 0.9].forEach((rib) =>
        works.box([x, y, far - 1.4 + rib], [3.14, 3.14, 0.16], '#8f959a'),
      );
    } else {
      works.box([x, y, far - 0.35], [1.5, tall, 0.5], '#a7acaf');
      works.box([x, y, far - 0.63], [1.12, tall - 0.42, 0.08], '#3b4045');
      works.add(
        pipe(
          [
            [x + 0.5, y + 0.2, far - 0.4],
            [x + 0.7, y - 1.5, far * 0.72],
            [x * 0.5, y - 1.3, far * 0.45],
            [x * 0.2, y - 0.2, far * 0.15],
          ],
          0.13,
          14,
          6,
        ),
        '#e4e4e0',
      );
    }
  });
  works.add(rod([0, 60, 0], [0, 106, 0], 0.35, 10), '#7e858b');
  return works.build();
}

export function lightningGeometry(): BufferGeometry {
  const works = new Works();
  const top = 152;
  const levels = Array.from(
    { length: 15 },
    (_, index) => -9 + ((top + 9) * index ** 0.92) / 14 ** 0.92,
  );
  lattice(works, {
    at: [0, 0, 0],
    low: 8,
    high: 1.7,
    levels,
    leg: 0.55,
    brace: 0.24,
    color: '#a9aeb2',
    braceColor: '#b9bdc0',
  });
  works.box([0, top, 0], [4.4, 0.6, 4.4], '#8f959a');
  works.box([0, top * 0.62, 0], [7, 0.4, 7], '#8f959a');
  works.add(
    lathe(
      [
        [top, 1.1],
        [top + 24, 0.8],
        [top + 24.2, 0.25],
        [LAUNCHER.lightning.height, 0.12],
      ],
      { segments: 16 },
    ),
    '#eceeee',
  );
  return works.build();
}
