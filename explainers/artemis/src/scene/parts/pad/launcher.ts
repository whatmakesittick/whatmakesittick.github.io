import type { BufferGeometry } from 'three';
import type { Point } from '../../../ids';
import { BOOSTER, GROUND_BELOW_ENGINES, LAUNCHER } from '../../../model/scale';
import { lathe, pipe, rod } from '../../geometry/solids';
import { MOUND } from '../../constants';
import { Works, lattice } from './lattice';

const { deck, trench } = LAUNCHER;
const FLOOR = deck.top - deck.height;
export const DECK_Z = -6.5;
const HOLE = { x: 9.6, z: 6.4 } as const;
export const TRENCH_DEPTH = 13;

export function launcherGeometry(): BufferGeometry {
  const works = new Works();
  const [halfX, halfZ] = [deck.length / 2, deck.width / 2];
  const middle = deck.top - deck.height / 2;
  const [north, south] = [DECK_Z - halfZ, DECK_Z + halfZ];
  const slab = (x0: number, x1: number, z0: number, z1: number) =>
    works.box([(x0 + x1) / 2, middle, (z0 + z1) / 2], [x1 - x0, deck.height, z1 - z0], '#767c81');
  slab(-halfX, -HOLE.x, north, south);
  slab(HOLE.x, halfX, north, south);
  slab(-HOLE.x, HOLE.x, north, -HOLE.z);
  slab(-HOLE.x, HOLE.x, HOLE.z, south);
  const ribs = 22;
  for (let rib = 0; rib <= ribs; rib += 1) {
    const x = -halfX + (deck.length * rib) / ribs;
    [north - 0.12, south + 0.12].forEach((z) =>
      works.box([x, middle, z], [0.26, deck.height, 0.3], '#5d6368'),
    );
    const z = north + (deck.width * rib) / ribs;
    [-halfX - 0.12, halfX + 0.12].forEach((side) =>
      works.box([side, middle, z], [0.3, deck.height, 0.26], '#5d6368'),
    );
  }
  [deck.top - 0.2, middle, FLOOR + 0.3].forEach((y) => {
    [north - 0.2, south + 0.2].forEach((z) =>
      works.box([0, y, z], [deck.length + 0.6, 0.5, 0.36], '#8a9095'),
    );
    [-halfX - 0.2, halfX + 0.2].forEach((x) =>
      works.box([x, y, DECK_Z], [0.36, 0.5, deck.width + 0.6], '#8a9095'),
    );
  });
  [0.55, 1.1].forEach((rail) => {
    [north, south].forEach((z) =>
      works.box([0, deck.top + rail, z], [deck.length, 0.07, 0.07], '#d5d8d9'),
    );
    [-halfX, halfX].forEach((x) =>
      works.box([x, deck.top + rail, DECK_Z], [0.07, 0.07, deck.width], '#d5d8d9'),
    );
  });
  [-1, 1].forEach((side) => {
    [-1, 1].forEach((end) => {
      works.box([side * (halfX - 6), 0, DECK_Z + end * (halfZ - 5)], [4, 2, 4], '#8f8b82');
    });
    pedestal(works, side * BOOSTER.offset);
    for (let nozzle = 0; nozzle < 3; nozzle += 1)
      works.add(
        pipe(
          [
            [side * 14, deck.top, -5 + nozzle * 5],
            [side * 14, deck.top + 3.4, -5 + nozzle * 5],
            [side * 12.2, deck.top + 3.9, -5 + nozzle * 5],
            [side * 11, deck.top + 2.9, -5 + nozzle * 5],
          ],
          0.7,
          12,
          10,
        ),
        '#c3c7c8',
      );
  });
  works.box([17, deck.top + 2, -14], [7, 4, 7], '#9aa0a4');
  works.box([-18, deck.top + 1.6, -13], [6, 3.2, 8], '#8b9196');
  works.box([18, deck.top + 1, 6], [5, 2, 5], '#a7acae');
  works.box([-17.5, deck.top + 1.2, 7], [4, 2.4, 4], '#a0a5a8');
  return works.build();
}

function pedestal(works: Works, x: number): void {
  const top = GROUND_BELOW_ENGINES + 0.4;
  lattice(works, {
    at: [x, 0, 0],
    low: 2.9,
    high: 2.05,
    levels: [deck.top, (deck.top + top) / 2, top],
    leg: 0.95,
    brace: 0.4,
    color: '#b8bab7',
    braceColor: '#9ea2a2',
  });
  works.add(
    lathe(
      [
        [top - 0.5, 2.85],
        [top, 2.75],
      ],
      { segments: 28 },
    ).translate(x, 0, 0),
    '#cfd0cb',
  );
}

export function mastGeometry(side: 1 | -1): BufferGeometry {
  const works = new Works();
  const { height } = LAUNCHER.mast;
  const foot: Point = [0, deck.top, 0];
  works.box([0, deck.top + height / 2, side * 1.2], [3.4, height, 1.6], '#a4a9ab');
  works.box([0, deck.top + height / 2, side * 2.2], [2.2, height * 0.94, 0.8], '#c4c8c9');
  works.box([0, deck.top + 0.6, side * 1.4], [4.4, 1.2, 4], '#7f858a');
  works.beam([0, deck.top + height - 0.4, side], [0, 22.2, -side * 3.5], 1.3, '#d2d5d5', 0.8);
  works.box([0, 23, -side * 4.05], [1.7, 1.9, 0.3], '#e2e2dd');
  [-0.45, 0, 0.45].forEach((x, index) =>
    works.add(
      pipe(
        [
          [x, deck.top + 1, side * 2.8],
          [x, deck.top + height * 0.8, side * 2.7],
          [x, deck.top + height + 1.4, side * 0.6],
          [x, 22.6, -side * 3.6],
        ],
        index === 1 ? 0.2 : 0.12,
        18,
        8,
      ),
      index === 1 ? '#e9eaea' : '#b9bdbd',
    ),
  );
  return works.build().translate(foot[0], 0, 0);
}

export function trenchGeometry(): BufferGeometry {
  const works = new Works();
  const { length, width } = trench;
  const wall = '#a29c90';
  [-1, 1].forEach((side) =>
    works.box(
      [side * (width / 2 + 0.5), -TRENCH_DEPTH / 2 - 0.05, 0],
      [1, TRENCH_DEPTH, length],
      wall,
    ),
  );
  works.box([0, -TRENCH_DEPTH - 0.4, 0], [width, 0.8, length + 40], '#7d776c');
  const slope = 15;
  [-1, 1].forEach((side) =>
    works.beam([0, -1.5, 0], [0, -TRENCH_DEPTH, side * slope], width, '#5a5048', 0.6),
  );
  [-1, 1].forEach((side) => {
    works.box([side * (width / 2 + 0.6), 0.55, 0], [0.12, 0.1, length], '#c9a14e');
    works.box([side * (width / 2 + 0.6), 1.1, 0], [0.12, 0.1, length], '#c9a14e');
    for (let post = 0; post <= 26; post += 1)
      works.box(
        [side * (width / 2 + 0.6), 0.55, -length / 2 + (length * post) / 26],
        [0.1, 1.1, 0.1],
        '#c9a14e',
      );
  });
  return works.build();
}

const BALL_ROWS = 24;

function tank(works: Works, [x, z]: readonly [number, number], radius: number): void {
  const low = -MOUND.height;
  const points: [number, number][] = [];
  for (let row = 0; row <= BALL_ROWS; row += 1) {
    const turn = (Math.PI * row) / BALL_ROWS;
    points.push([low + radius + 3 - radius * Math.cos(turn), radius * Math.sin(turn)]);
  }
  works.add(lathe(points, { segments: 48 }).translate(x, 0, z), '#eceeec');
  for (let leg = 0; leg < 8; leg += 1) {
    const turn = (leg * Math.PI) / 4;
    const [dx, dz] = [Math.sin(turn) * radius * 0.92, Math.cos(turn) * radius * 0.92];
    works.beam([x + dx, low, z + dz], [x + dx, low + radius + 3, z + dz], 0.5, '#cfd2d2');
  }
}

const WATER_TANK = { low: 63, high: 73, radius: 7.8, bowl: 7.5, dome: 5.6, rows: 10 } as const;
const WALKWAY: readonly (readonly [number, number])[] = [
  [62.8, 7.8],
  [62.8, 8.9],
  [63.1, 8.9],
  [63.1, 7.8],
];

function waterTankProfile(): readonly (readonly [number, number])[] {
  const { low, high, radius, bowl, dome, rows } = WATER_TANK;
  const turns = Array.from({ length: rows + 1 }, (_, row) => (row * Math.PI) / 2 / rows);
  return [
    ...turns.map((turn) => [low - bowl * Math.cos(turn), radius * Math.sin(turn)] as const),
    ...turns.map((turn) => [high + dome * Math.sin(turn), radius * Math.cos(turn)] as const),
  ];
}

export function yardGeometry(): BufferGeometry {
  const works = new Works();
  const low = -MOUND.height;
  const water: Point = [118, 0, -62];
  for (let leg = 0; leg < 8; leg += 1) {
    const turn = (leg * Math.PI) / 4;
    const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
    works.beam(
      [water[0] + dx * 9, low, water[2] + dz * 9],
      [water[0] + dx * 6.4, 62, water[2] + dz * 6.4],
      0.7,
      '#d7dadb',
    );
    [14, 38].forEach((y) => {
      const out = 9 - ((y - low) / (62 - low)) * 2.6;
      const next = turn + Math.PI / 4;
      works.beam(
        [water[0] + dx * out, y, water[2] + dz * out],
        [water[0] + Math.sin(next) * out, y, water[2] + Math.cos(next) * out],
        0.35,
        '#c5c9ca',
      );
    });
  }
  works.add(lathe(waterTankProfile()).translate(water[0], 0, water[2]), '#e9ebea');
  works.add(lathe(WALKWAY, { segments: 48 }).translate(water[0], 0, water[2]), '#c5c9ca');
  works.add(rod([water[0], low, water[2]], [water[0], 58, water[2]], 1.3, 14), '#d9dcdc');
  tank(works, [196, -150], 12);
  tank(works, [-176, -128], 10.5);
  tank(works, [-190, -60], 6);
  works.beam([-168, low + 4, -120], [-30, -1, -46], 1.1, '#c9cccb', 0.5);
  works.beam([186, low + 4, -142], [36, -1, -46], 1.1, '#c9cccb', 0.5);
  const sheds: readonly (readonly [number, number, number, number, number])[] = [
    [-96, -84, 16, 6, 10],
    [-112, -30, 12, 5, 18],
    [104, 8, 14, 5, 9],
    [92, -104, 20, 7, 12],
    [-60, -122, 24, 6, 12],
    [150, -96, 12, 4, 8],
  ];
  sheds.forEach(([x, z, wide, tall, deep]) => {
    works.box([x, low + tall / 2, z], [wide, tall, deep], '#c8c5bb');
    works.box([x, low + tall + 0.2, z], [wide + 0.6, 0.4, deep + 0.6], '#8f9293');
  });
  const lamps: readonly (readonly [number, number])[] = [
    [-52, -58],
    [54, -60],
    [58, 40],
    [-56, 44],
  ];
  lamps.forEach(([x, z]) => {
    works.beam([x, 0, z], [x, 24, z], 0.5, '#b4b8ba');
    works.box([x, 24.6, z], [4.2, 2, 0.5], '#dfe2e2');
  });
  const cars: readonly (readonly [number, number, string])[] = [
    [-40, 26, '#f2f2f0'],
    [-44, 21, '#e9e9e6'],
    [38, 30, '#30343a'],
    [44, -34, '#f2f2f0'],
  ];
  cars.forEach(([x, z, color]) => {
    works.box([x, 0.85, z], [2, 1.1, 4.8], color);
    works.box([x, 1.75, z - 0.3], [1.8, 0.8, 2.8], '#2a3138');
  });
  return works.build();
}
