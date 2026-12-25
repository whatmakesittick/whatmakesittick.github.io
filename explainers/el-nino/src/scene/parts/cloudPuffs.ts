import { FULL_TURN, lerp } from '@core/math';
import { clampedCurve } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { TOWERS } from '../constants';
import { FAIR_CLOUDS, LOCAL_CLOUDS, hasAnvil } from './cloudHomes';

export interface Puff {
  readonly home: number;
  readonly at: readonly [x: number, y: number, z: number];
  readonly size: readonly [across: number, up: number];
  readonly seed: number;
  readonly thin: number;
}

const SEED = 98;
const GOLDEN_TURN = FULL_TURN * 0.381966;
const TOWER = { body: 46, bumps: 26, anvil: 18 } as const;
const LOCAL = { body: 22, bumps: 10, anvil: 8 } as const;
const HEAP = { puffs: 9, spread: 0.74 } as const;
const DEPTH_SHARE = 0.78;
const ANVIL_LEANS = 0.42;

interface Turret {
  readonly x: number;
  readonly z: number;
  readonly lean: number;
  readonly height: number;
  readonly radius: number;
  readonly share: number;
}

const FLARED: readonly Key<number>[] = [
  [0, 1],
  [0.16, 0.92],
  [0.4, 0.7],
  [0.66, 0.6],
  [0.82, 0.76],
  [0.93, 1.1],
];
const ROUNDED: readonly Key<number>[] = [
  [0, 1],
  [0.35, 0.92],
  [0.68, 0.7],
  [0.86, 0.46],
  [0.97, 0.16],
];

function around(turn: number, reach: number): readonly [x: number, z: number] {
  return [Math.cos(turn) * reach, Math.sin(turn) * reach * DEPTH_SHARE];
}

function turretsOf(home: number, random: Random): readonly Turret[] {
  const side = random() < 0.5 ? -1 : 1;
  const main = hasAnvil(home)
    ? { height: 1, radius: 0.76, share: 0.56 }
    : { height: 1, radius: 0.74, share: 0.5 };
  return [
    { ...main, x: side * -0.14, z: 0, lean: side * 0.14 },
    {
      x: side * lerp(0.62, 0.8, random()),
      z: 0.18,
      lean: side * 0.1,
      height: lerp(0.44, 0.66, random()),
      radius: 0.56,
      share: 0.27,
    },
    {
      x: side * -lerp(0.66, 0.86, random()),
      z: -0.12,
      lean: side * -0.12,
      height: lerp(0.24, 0.42, random()),
      radius: 0.5,
      share: 0.17,
    },
  ];
}

interface Column {
  readonly count: number;
  readonly reach: readonly [least: number, most: number];
  readonly size: readonly [low: number, high: number];
}

function column(home: number, turret: Turret, plan: Column, random: Random): Puff[] {
  const { count, reach, size } = plan;
  const shape = turret.height === 1 && hasAnvil(home) ? FLARED : ROUNDED;
  return Array.from({ length: count }, (_, index) => {
    const height = 0.04 + 0.92 * ((index + random()) / count);
    const radius = turret.radius * clampedCurve(shape, height);
    const [x, z] = around(
      index * GOLDEN_TURN + turret.x * 9,
      radius * lerp(reach[0], reach[1], Math.sqrt(random())),
    );
    const across = turret.radius * lerp(size[0], size[1], height) * (0.72 + 0.56 * random());
    const sway = 0.07 * Math.sin(height * 7 + turret.x * 5);
    return {
      home,
      at: [turret.x + turret.lean * height + sway + x, height * turret.height, turret.z + z],
      size: [across, across * 0.94],
      seed: random(),
      thin: 0,
    };
  });
}

function tower(home: number, body: number, bumps: number, random: Random): Puff[] {
  return turretsOf(home, random).flatMap((turret) => [
    ...column(
      home,
      turret,
      { count: Math.round(body * turret.share), reach: [0, 0.74], size: [0.66, 0.5] },
      random,
    ),
    ...column(
      home,
      turret,
      { count: Math.round(bumps * turret.share), reach: [0.72, 0.98], size: [0.36, 0.26] },
      random,
    ),
  ]);
}

function anvil(home: number, count: number, random: Random): Puff[] {
  return Array.from({ length: count }, (_, index) => {
    const share = (index + 0.5) / count;
    const [x, z] = around(index * GOLDEN_TURN + 1.1, Math.sqrt(share) * 1.36);
    const size = lerp(0.92, 0.66, share) * (0.8 + 0.4 * random());
    return {
      home,
      at: [x * 1.3 + ANVIL_LEANS * (0.4 + share), 0.925 + 0.045 * random() + 0.02 * share, z],
      size: [size, lerp(0.32, 0.15, share)],
      seed: random(),
      thin: lerp(0.3, 1, share),
    };
  });
}

function heap(home: number, random: Random): Puff[] {
  return Array.from({ length: HEAP.puffs }, (_, index) => {
    const share = index / (HEAP.puffs - 1);
    const middle = 1 - Math.abs(share - 0.5) * 1.5;
    const size = lerp(0.2, 0.46, middle) * (0.8 + 0.35 * random());
    return {
      home,
      at: [
        (share - 0.5) * 2 * HEAP.spread,
        0.1 + 0.62 * middle * random(),
        (random() - 0.5) * 0.45,
      ],
      size: [size, size * 0.74],
      seed: random(),
      thin: 0,
    };
  });
}

export function cloudPuffs(share: number): Puff[] {
  const random = seededRandom(SEED);
  const kept = (count: number) => Math.max(Math.round(count * share), 1);
  const homes = (count: number, first: number) =>
    Array.from({ length: count }, (_, index) => first + index);
  const tall = (home: number, counts: typeof TOWER | typeof LOCAL) => [
    ...tower(home, kept(counts.body), kept(counts.bumps), random),
    ...(hasAnvil(home) ? anvil(home, kept(counts.anvil), random) : []),
  ];
  return [
    ...homes(TOWERS, 0).flatMap((home) => tall(home, TOWER)),
    ...homes(FAIR_CLOUDS, TOWERS).flatMap((home) => heap(home, random)),
    ...homes(LOCAL_CLOUDS, TOWERS + FAIR_CLOUDS).flatMap((home) => tall(home, LOCAL)),
  ];
}
