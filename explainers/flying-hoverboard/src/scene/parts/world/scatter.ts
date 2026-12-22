import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { WATER_Y, riverCentreZ, terrainHeightAt } from '../../../model/layout';
import { cliffRelief } from './grid';
import { between } from './noise';
import { CENTRE, JETTY, PAVING, PLATFORM, ROAD, STAIR, WATER_EDGE } from './site';
import type { Span } from './site';

export type TreeKind = 'conifer' | 'broadleaf';

export interface RockSpot {
  x: number;
  y: number;
  z: number;
  size: number;
  squash: number;
  turn: number;
  shade: number;
}

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  height: number;
  width: number;
  kind: TreeKind;
  turn: number;
  shade: number;
}

interface Zone {
  x: Span;
  o: Span;
  count: number;
  size: Span;
  edgeBias?: number;
}

interface RockZone extends Zone {
  squash: Span;
  wet?: Span;
}

interface TreeZone extends Zone {
  conifers: number;
  slender: Span;
}

const RUN_X: Span = [-150, 450];
const MAX_TRIES = 40;
const SINK = 0.25;
const ROCK_SINK = 0.5;
const CLIFF_REST_M = 0.4;
const CLEARANCE = 2;
const SEEDS = { rocks: 7, trees: 19 } as const;

const ROCK_ZONES: readonly RockZone[] = [
  {
    x: RUN_X,
    o: [-32.5, -27],
    count: 30,
    size: [0.5, 1.7],
    squash: [0.5, 0.8],
    wet: [-0.6, 0.1],
  },
  {
    x: RUN_X,
    o: [26.5, 31.2],
    count: 16,
    size: [0.5, 1.5],
    squash: [0.45, 0.75],
    wet: [-0.6, 0.1],
  },
  { x: RUN_X, o: [16, 23], count: 3, size: [0.8, 1.4], squash: [0.5, 0.7], wet: [-0.5, -0.1] },
  { x: RUN_X, o: [-22, -16], count: 3, size: [0.8, 1.4], squash: [0.5, 0.7], wet: [-0.5, -0.1] },
  { x: RUN_X, o: [31.5, 37], count: 14, size: [0.3, 0.9], squash: [0.5, 0.8] },
];

const TREE_ZONES: readonly TreeZone[] = [
  {
    x: [-260, 560],
    o: [-71, -112],
    count: 115,
    size: [9, 16],
    conifers: 0.75,
    slender: [0.22, 0.28],
    edgeBias: 1.6,
  },
  {
    x: [-230, 530],
    o: [72, 165],
    count: 165,
    size: [8, 14],
    conifers: 0.55,
    slender: [0.24, 0.32],
  },
  {
    x: [-230, 530],
    o: [165, 240],
    count: 35,
    size: [9, 15],
    conifers: 0.65,
    slender: [0.24, 0.3],
  },
  { x: [-150, 460], o: [41.5, 60], count: 24, size: [6, 9], conifers: 0.3, slender: [0.38, 0.48] },
  { x: RUN_X, o: [-66, -38], count: 36, size: [1.2, 2.8], conifers: 0.15, slender: [0.55, 0.75] },
  { x: RUN_X, o: [-36, -33], count: 10, size: [1.5, 3], conifers: 0, slender: [0.6, 0.8] },
  { x: RUN_X, o: [36, 38.4], count: 15, size: [4, 7], conifers: 0.2, slender: [0.45, 0.6] },
];

const KEEP_OUT: readonly { x: Span; o: Span }[] = [
  { x: [-6, 6], o: [-6, 41] },
  { x: [STAIR.x[0] - CLEARANCE, STAIR.landing.x[1] + CLEARANCE], o: [34, 42] },
  { x: [PLATFORM.x[0] - 2, PLATFORM.x[1] + 2], o: [-6, 41] },
  { x: [CENTRE.x[0] - CLEARANCE, CENTRE.wing.x[1] + CLEARANCE], o: [CENTRE.z[0] - 2, 61] },
  { x: [-1e4, 1e4], o: [ROAD.z[0] - 1.5, ROAD.z[1] + 1.5] },
  ...PAVING.map((patch) => ({ x: patch.x, o: [patch.z[0] - 1, patch.z[1] + 1] as Span })),
  { x: JETTY.neck.x, o: JETTY.neck.z },
];

function blocked(x: number, o: number): boolean {
  return KEEP_OUT.some((area) => inside(x, area.x) && inside(o, area.o));
}

function inside(value: number, [from, to]: Span): boolean {
  return value >= Math.min(from, to) && value <= Math.max(from, to);
}

function pickSpot(zone: Zone, random: Random): readonly [number, number] | null {
  for (let tries = 0; tries < MAX_TRIES; tries += 1) {
    const x = between(random, ...zone.x);
    const share = zone.edgeBias ? random() ** zone.edgeBias : random();
    const o = zone.o[0] + (zone.o[1] - zone.o[0]) * share;
    if (!blocked(x, o)) return [x, o];
  }
  return null;
}

function scatter<T>(
  zones: readonly Zone[],
  seed: number,
  place: (x: number, o: number, zone: Zone, random: Random) => T,
): T[] {
  const random = seededRandom(seed);
  return zones.flatMap((zone) => {
    const spots: T[] = [];
    for (let index = 0; index < zone.count; index += 1) {
      const spot = pickSpot(zone, random);
      if (spot) spots.push(place(spot[0], spot[1], zone, random));
    }
    return spots;
  });
}

function rockAt(x: number, o: number, zone: Zone, random: Random): RockSpot {
  const { squash: squashRange, wet } = zone as RockZone;
  const size = between(random, ...zone.size);
  const squash = between(random, ...squashRange);
  const z = riverCentreZ(x) + o;
  const ground = terrainHeightAt(x, z) - size * squash * ROCK_SINK;
  const y =
    wet && Math.abs(o) < WATER_EDGE ? WATER_Y + size * squash * between(random, ...wet) : ground;
  return {
    x,
    y: Math.max(y, ground),
    z,
    size,
    squash,
    turn: random() * FULL_TURN,
    shade: random(),
  };
}

function treeAt(x: number, o: number, zone: Zone, random: Random): TreeSpot {
  const { conifers, slender } = zone as TreeZone;
  const height = between(random, ...zone.size);
  const ground = terrainHeightAt(x, riverCentreZ(x) + o);
  return {
    x,
    y: ground - SINK,
    z: riverCentreZ(x) + o + cliffRelief(x, ground, o),
    height,
    width: height * between(random, ...slender),
    kind: random() < conifers ? 'conifer' : 'broadleaf',
    turn: random() * FULL_TURN,
    shade: random(),
  };
}

function hangsOnCliff({ x, y, z }: RockSpot): boolean {
  return z < riverCentreZ(x) && y > WATER_Y + CLIFF_REST_M;
}

export function rockSpots(): RockSpot[] {
  return scatter(ROCK_ZONES, SEEDS.rocks, rockAt).filter((rock) => !hangsOnCliff(rock));
}

export function wetRocks(): RockSpot[] {
  return rockSpots().filter(
    (rock) =>
      Math.abs(rock.z - riverCentreZ(rock.x)) < WATER_EDGE &&
      rock.y + rock.size * rock.squash > WATER_Y,
  );
}

export function treeSpots(): TreeSpot[] {
  return scatter(TREE_ZONES, SEEDS.trees, treeAt);
}
