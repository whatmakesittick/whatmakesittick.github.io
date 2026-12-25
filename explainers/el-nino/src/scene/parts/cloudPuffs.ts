import { FULL_TURN, lerp, smoothstep } from '@core/math';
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
const TOWER = { body: 52, bumps: 40, anvil: 30 } as const;
const LOCAL = { body: 32, bumps: 22, anvil: 0 } as const;
const SHELF = { puffs: 11, reach: 1.08, thick: 0.2 } as const;
const HEAP = { puffs: 10, spread: 0.74, lit: 0.7, sky: 1.5 } as const;
const DEPTH_SHARE = 0.78;
const ANVIL = { from: 0.8, thick: 0.17, reach: 1.62, leans: 0.62, dome: 0.16 } as const;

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
  [0.2, 0.98],
  [0.45, 0.8],
  [0.66, 0.78],
  [0.8, 1],
  [0.93, 1.3],
];
const ROUNDED: readonly Key<number>[] = [
  [0, 1],
  [0.35, 0.96],
  [0.68, 0.78],
  [0.86, 0.5],
  [0.97, 0.18],
];

function around(turn: number, reach: number): readonly [x: number, z: number] {
  return [Math.cos(turn) * reach, Math.sin(turn) * reach * DEPTH_SHARE];
}

function turretsOf(home: number, random: Random): readonly Turret[] {
  const side = random() < 0.5 ? -1 : 1;
  const main = { height: 1, radius: hasAnvil(home) ? 0.72 : 0.7, share: 0.46 };
  return [
    { ...main, x: side * -0.12, z: -0.1, lean: side * 0.12 },
    {
      x: side * lerp(0.6, 0.76, random()),
      z: 0.16,
      lean: side * 0.08,
      height: lerp(0.5, 0.74, random()),
      radius: 0.52,
      share: 0.24,
    },
    {
      x: side * -lerp(0.66, 0.86, random()),
      z: -0.12,
      lean: side * -0.1,
      height: lerp(0.3, 0.48, random()),
      radius: 0.46,
      share: 0.16,
    },
    {
      x: side * lerp(-0.2, 0.3, random()),
      z: 0.62,
      lean: 0,
      height: lerp(0.2, 0.38, random()),
      radius: 0.44,
      share: 0.14,
    },
  ];
}

interface Column {
  readonly count: number;
  readonly reach: readonly [least: number, most: number];
  readonly size: readonly [low: number, high: number];
  readonly tallest: number;
}

function column(home: number, turret: Turret, plan: Column, random: Random): Puff[] {
  const { count, reach, size, tallest } = plan;
  const shape = turret.height === 1 && hasAnvil(home) ? FLARED : ROUNDED;
  return Array.from({ length: count }, (_, index) => {
    const height = 0.04 + tallest * ((index + random()) / count);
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
      {
        count: Math.round(body * turret.share),
        reach: [0, 0.74],
        size: [0.64, 0.52],
        tallest: 0.92,
      },
      random,
    ),
    ...column(
      home,
      turret,
      {
        count: Math.round(bumps * turret.share),
        reach: [0.62, 0.88],
        size: [0.38, 0.28],
        tallest: 0.76,
      },
      random,
    ),
  ]);
}

function anvil(home: number, count: number, random: Random): Puff[] {
  const { from, thick, reach, leans, dome } = ANVIL;
  return Array.from({ length: count }, (_, index) => {
    const share = (index + 0.5) / count;
    const [x, z] = around(index * GOLDEN_TURN + 1.1, Math.sqrt(share) * reach);
    const size = lerp(0.62, 0.8, share) * (0.8 + 0.4 * random());
    const middle = 1 - share;
    return {
      home,
      at: [
        x * 1.25 + leans * share,
        from + thick * lerp(0.62, 0.9, share) + dome * middle ** 3 * random(),
        z,
      ],
      size: [size, lerp(0.42, 0.16, share)],
      seed: random(),
      thin: smoothstep(share, 0.12, 0.95),
    };
  });
}

function shelf(home: number, random: Random): Puff[] {
  const { puffs, reach, thick } = SHELF;
  return Array.from({ length: puffs }, (_, index) => {
    const [x, z] = around(index * GOLDEN_TURN, Math.sqrt((index + 0.5) / puffs) * reach);
    return {
      home,
      at: [x, 0.015 + 0.02 * random(), z],
      size: [lerp(0.5, 0.66, random()), thick],
      seed: random(),
      thin: 0.3,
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
    ...shelf(home, random),
    ...(hasAnvil(home) ? anvil(home, kept(counts.anvil), random) : []),
  ];
  return [
    ...homes(TOWERS, 0).flatMap((home) => tall(home, TOWER)),
    ...homes(FAIR_CLOUDS, TOWERS).flatMap((home) => heap(home, random)),
    ...homes(LOCAL_CLOUDS, TOWERS + FAIR_CLOUDS).flatMap((home) => tall(home, LOCAL)),
  ];
}

export interface PuffLight {
  readonly sun: number;
  readonly sky: number;
}

const TYPICAL = { foot: 1.5, height: 4.4 } as const;
const SHADES = { sun: 1, sky: 0.62, spread: 0.7 } as const;

function shadeToward(
  direction: readonly number[],
  spot: readonly number[],
  others: readonly (readonly number[])[],
): number {
  return others.reduce((sum, other) => {
    const away = [0, 1, 2].map((axis) => other[axis] - spot[axis]);
    const along = away.reduce((total, value, axis) => total + value * direction[axis], 0);
    if (along <= 0) return sum;
    const beside = away.reduce((total, value) => total + value * value, 0) - along * along;
    const radius = other[3];
    const cover = Math.exp(-beside / (radius * radius * SHADES.spread));
    return sum + cover * Math.min(along / radius, 1) * other[4];
  }, 0);
}

export function puffLights(puffs: readonly Puff[], key: readonly number[]): PuffLight[] {
  const { foot, height } = TYPICAL;
  const up = [0, 1, 0];
  const balls = puffs.map(({ at, size, thin }) => [
    at[0] * foot,
    at[1] * height,
    at[2] * foot,
    Math.sqrt(size[0] * size[1]) * foot,
    1 - 0.75 * thin,
  ]);
  const byHome = new Map<number, number[][]>();
  puffs.forEach(({ home }, index) => {
    byHome.set(home, [...(byHome.get(home) ?? []), balls[index]]);
  });
  const own = puffs.map(({ home }, index) => {
    const others = byHome.get(home) ?? [];
    return {
      sun: Math.exp(-shadeToward(key, balls[index], others) * SHADES.sun),
      sky: Math.exp(-shadeToward(up, balls[index], others) * SHADES.sky),
    };
  });
  return puffs.map(({ home }, index) => {
    const shared = { sun: 0, sky: 0, weight: 0 };
    puffs.forEach((other, near) => {
      if (other.home !== home) return;
      const [x, y, z, radius] = balls[index];
      const [toX, toY, toZ] = balls[near];
      const weight = Math.exp(-((x - toX) ** 2 + (y - toY) ** 2 + (z - toZ) ** 2) / radius ** 2);
      shared.sun += own[near].sun * weight;
      shared.sky += own[near].sky * weight;
      shared.weight += weight;
    });
    const lit = home >= TOWERS && home < TOWERS + FAIR_CLOUDS ? HEAP.lit : 0;
    return {
      sun: lerp(shared.sun / shared.weight, 1, lit),
      sky: lerp(shared.sky / shared.weight, HEAP.sky, lit),
    };
  });
}
