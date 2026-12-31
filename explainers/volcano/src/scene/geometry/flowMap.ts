import { clamp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { MOMENTS, floorAt, unitOf } from '../../model';
import type { GroundAt } from './summitGround';

export const FLOW_BOX = { west: -2, north: -14, width: 31, depth: 21.5 } as const;
export const FLOW_CELLS = { columns: 124, rows: 86 } as const;

export type Path = readonly (readonly [x: number, z: number])[];

export const CHANNELS: Readonly<Record<'first' | 'turned', Path>> = {
  first: [
    [0.35, -0.7],
    [0.75, -1.9],
    [1.5, -3.6],
    [2.9, -5.6],
    [5.4, -7.4],
    [9, -8.2],
    [13.5, -7.2],
    [18, -5.4],
  ],
  turned: [
    [0.35, -0.7],
    [0.4, -2],
    [0.65, -3.2],
    [1.35, -4.7],
    [2.1, -6.1],
    [3.1, -7.6],
    [4.4, -9],
    [6.6, -10.3],
    [10.5, -11],
    [15, -10.6],
  ],
};

export interface FlowMap {
  readonly arrival: Float32Array;
  readonly along: Float32Array;
  readonly wayX: Float32Array;
  readonly wayZ: Float32Array;
  readonly first: Float32Array;
  readonly turned: Float32Array;
  readonly streams: Float32Array;
  readonly open: Uint8Array;
}

const SEED = 77;
const NEVER = 1e9;
const HIGHEST = 0.12;
const UPHILL = 90;
const ROUGH = 2.4;
const PULL = 7;
const WIDTH = { from: 0.28, to: 1.5, over: 16 } as const;
const LUMPS = 9;
const STREAM = { fewest: 5, span: 6 } as const;
const NEIGHBOURS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

const { columns: COLUMNS, rows: ROWS } = FLOW_CELLS;
const CELLS = COLUMNS * ROWS;
const CELL = { x: FLOW_BOX.width / COLUMNS, z: FLOW_BOX.depth / ROWS } as const;

export function placeOfCell(cell: number): readonly [x: number, z: number] {
  return [
    FLOW_BOX.west + ((cell % COLUMNS) + 0.5) * CELL.x,
    FLOW_BOX.north + (Math.floor(cell / COLUMNS) + 0.5) * CELL.z,
  ];
}

function cellOf(x: number, z: number): number {
  const column = Math.floor((x - FLOW_BOX.west) / CELL.x);
  return Math.floor((z - FLOW_BOX.north) / CELL.z) * COLUMNS + column;
}

class Queue {
  private readonly cells: number[] = [];
  private readonly costs: number[] = [];

  get size(): number {
    return this.cells.length;
  }

  push(cell: number, cost: number): void {
    const { cells, costs } = this;
    let at = cells.length;
    while (at > 0) {
      const above = (at - 1) >> 1;
      if (costs[above] <= cost) break;
      cells[at] = cells[above];
      costs[at] = costs[above];
      at = above;
    }
    cells[at] = cell;
    costs[at] = cost;
  }

  pop(): readonly [cell: number, cost: number] {
    const { cells, costs } = this;
    const top = [cells[0], costs[0]] as const;
    const cell = cells.pop() ?? 0;
    const cost = costs.pop() ?? 0;
    const { length } = cells;
    let at = 0;
    while (length > 0) {
      let below = at * 2 + 1;
      if (below >= length) break;
      if (below + 1 < length && costs[below + 1] < costs[below]) below += 1;
      if (costs[below] >= cost) break;
      cells[at] = cells[below];
      costs[at] = costs[below];
      at = below;
    }
    if (length > 0) {
      cells[at] = cell;
      costs[at] = cost;
    }
    return top;
  }
}

function nearness(path: Path): Float32Array {
  return Float32Array.from({ length: CELLS }, (_, cell) => {
    const [x, z] = placeOfCell(cell);
    let nearest = 0;
    let length = 0;
    for (let index = 1; index < path.length; index += 1) {
      const [[fromX, fromZ], [toX, toZ]] = [path[index - 1], path[index]];
      const [wayX, wayZ] = [toX - fromX, toZ - fromZ];
      const long = Math.hypot(wayX, wayZ);
      const share = Math.min(
        1,
        Math.max(0, ((x - fromX) * wayX + (z - fromZ) * wayZ) / (long * long)),
      );
      const away = Math.hypot(x - fromX - wayX * share, z - fromZ - wayZ * share);
      const wide =
        WIDTH.from + (WIDTH.to - WIDTH.from) * smoothstep(length + long * share, 0, WIDTH.over);
      nearest = Math.max(nearest, Math.exp(-((away / wide) ** 2)));
      length += long;
    }
    return (
      nearest * (1 - smoothstep(x, path[path.length - 1][0] - 4, path[path.length - 1][0] + 3))
    );
  });
}

interface Spread {
  readonly order: number[];
  readonly parent: Int32Array;
}

function spread(
  heights: Float32Array,
  rough: Float32Array,
  channel: Float32Array,
  starts: readonly number[],
): Spread {
  const cost = new Float64Array(CELLS).fill(NEVER);
  const parent = new Int32Array(CELLS).fill(-1);
  const done = new Uint8Array(CELLS);
  const queue = new Queue();
  const order: number[] = [];
  starts.forEach((cell) => {
    cost[cell] = 0;
    queue.push(cell, 0);
  });
  while (queue.size > 0) {
    const [cell, reached] = queue.pop();
    if (done[cell]) continue;
    done[cell] = 1;
    order.push(cell);
    const column = cell % COLUMNS;
    for (const [east, south] of NEIGHBOURS) {
      const next = cell + south * COLUMNS + east;
      if (column + east < 0 || column + east >= COLUMNS || next < 0 || next >= CELLS) continue;
      if (done[next] || heights[next] > HIGHEST) continue;
      const rise = Math.max(0, heights[next] - heights[cell]);
      const way = Math.hypot(east * CELL.x, south * CELL.z);
      const total =
        reached + (way * rough[next]) / (1 + PULL * channel[next]) + rise * UPHILL * way;
      if (total >= cost[next]) continue;
      cost[next] = total;
      parent[next] = cell;
      queue.push(next, total);
    }
  }
  return { order, parent };
}

function roughness(): Float32Array {
  const random = seededRandom(SEED);
  const lattice = Float32Array.from({ length: (LUMPS * 3 + 2) * (LUMPS * 2 + 2) }, () => random());
  return Float32Array.from({ length: CELLS }, (_, cell) => {
    const across = ((cell % COLUMNS) / COLUMNS) * LUMPS * 3;
    const down = (Math.floor(cell / COLUMNS) / ROWS) * LUMPS * 2;
    const [column, row] = [Math.floor(across), Math.floor(down)];
    const at = (east: number, south: number) =>
      lattice[(row + south) * (LUMPS * 3 + 2) + column + east];
    const [x, z] = [smoothstep(across - column), smoothstep(down - row)];
    const value =
      (at(0, 0) * (1 - x) + at(1, 0) * x) * (1 - z) + (at(0, 1) * (1 - x) + at(1, 1) * x) * z;
    return 1 + ROUGH * value ** 2;
  });
}

function follow(
  { order, parent }: Spread,
  along: Float32Array,
  wayX: Float32Array,
  wayZ: Float32Array,
): void {
  order.forEach((cell) => {
    const before = parent[cell];
    if (before < 0) return;
    const [[x, z], [fromX, fromZ]] = [placeOfCell(cell), placeOfCell(before)];
    const long = Math.hypot(x - fromX, z - fromZ);
    along[cell] = along[before] + long;
    const keep = 0.75;
    const [nextX, nextZ] = [
      wayX[before] * keep + ((x - fromX) / long) * (1 - keep),
      wayZ[before] * keep + ((z - fromZ) / long) * (1 - keep),
    ];
    const size = Math.hypot(nextX, nextZ) || 1;
    wayX[cell] = nextX / size;
    wayZ[cell] = nextZ / size;
  });
}

function gathered({ order, parent }: Spread): Float32Array {
  const flux = new Float32Array(CELLS).fill(1);
  order.toReversed().forEach((cell) => {
    if (parent[cell] >= 0) flux[parent[cell]] += flux[cell];
  });
  return flux.map((cells) => clamp((Math.log2(cells) - STREAM.fewest) / STREAM.span, 0, 1));
}

function softened(field: Float32Array): Float32Array {
  return field.map((value, cell) => {
    let sum = value;
    let count = 1;
    for (const [east, south] of NEIGHBOURS) {
      const next = cell + south * COLUMNS + east;
      if (next < 0 || next >= CELLS) continue;
      sum += field[next];
      count += 1;
    }
    return sum / count;
  });
}

export function* flowMap(groundAt: GroundAt): Steps<FlowMap> {
  const heights = Float32Array.from({ length: CELLS }, (_, cell) => groundAt(...placeOfCell(cell)));
  const rough = roughness();
  yield;
  const first = nearness(CHANNELS.first);
  const turned = nearness(CHANNELS.turned);
  yield;
  const vents = [cellOf(0.35, 0), cellOf(0.7, -1.4)];
  const before = spread(heights, rough, first, vents);
  yield;
  const turnUnit = unitOf('channelTurns');
  const atTurn = floorAt(turnUnit, MOMENTS.channelTurns).covered;
  const early = before.order.slice(0, Math.round(atTurn * before.order.length));
  const after = spread(heights, rough, turned, early);
  yield;
  const arrival = new Float32Array(CELLS).fill(1);
  after.order.forEach((cell, rank) => {
    if (rank >= early.length) arrival[cell] = rank / after.order.length;
  });
  early.forEach((cell, rank) => {
    arrival[cell] = rank / after.order.length;
  });
  const along = new Float32Array(CELLS).fill(NEVER);
  const [wayX, wayZ] = [new Float32Array(CELLS), new Float32Array(CELLS)];
  vents.forEach((cell) => {
    along[cell] = 0;
  });
  const isEarly = new Uint8Array(CELLS);
  early.forEach((cell) => {
    isEarly[cell] = 1;
  });
  const whole: Spread = {
    order: [...early, ...after.order.filter((cell) => !isEarly[cell])],
    parent: after.parent.map((cell, at) => (isEarly[at] ? before.parent[at] : cell)),
  };
  follow(before, along, wayX, wayZ);
  follow(after, along, wayX, wayZ);
  yield;
  return {
    arrival: softened(arrival),
    along: along.map((value) => Math.min(value, 60)),
    wayX: softened(wayX),
    wayZ: softened(wayZ),
    first,
    turned,
    streams: gathered(whole),
    open: Uint8Array.from(heights, (height) => (height <= HIGHEST ? 1 : 0)),
  };
}
