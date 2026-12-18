import { GRAVITY } from '../../../model/constants';
import { PORTAL } from '../../../model/layout';
import { MOMENTS } from '../../../model/timeline';
import { CLOD_KIND, clodPose, heapScale } from './clods';
import type { Clod } from './clods';
import { DUST_KIND, spread } from './dustRecord';
import type { DustList } from './dustRecord';
import type { Xyz } from './geometry';
import { FLOOR } from './pieces';
import type { Cell } from './plug';

const FACE_Z = -PORTAL.plugRecess + 0.05;
const RELEASE_PUFFS = 5;
const CELL_GRAINS = 10;
const SLAB_TRAIL = 9;
const CHUNK_TRAIL = 1;
const GROUND_GONE = MOMENTS.groundGone;
const SLUMP_WAVES_S = [GROUND_GONE + 0.8, GROUND_GONE + 2.6, GROUND_GONE + 4.4];

export interface CloudLayers {
  haze: boolean;
}

function fallS(y: number): number {
  return Math.sqrt((2 * Math.max(0.2, y - FLOOR)) / GRAVITY);
}

function cellPoint(cell: Cell, a: number, b: number): [number, number] {
  const corner = cell.points[Math.floor(a * cell.points.length)];
  return [
    cell.centre[0] + (corner[0] - cell.centre[0]) * b,
    cell.centre[1] + (corner[1] - cell.centre[1]) * b,
  ];
}

function releases(list: DustList, cells: readonly Cell[]): void {
  cells.forEach((cell) => {
    spread(RELEASE_PUFFS, cell.index * 31 + 5000, (_k, h) => {
      const [x, y] = cellPoint(cell, h(0), 0.3 + 0.6 * h(1));
      list.add(
        DUST_KIND.puff,
        {
          origin: [x, y, 0.5],
          velocity: [(x - cell.centre[0]) * 0.5, -0.8, 1.5 + 1.5 * h(2)],
          start: cell.release + 0.05 + 0.3 * h(3),
          life: 5 + 2 * h(4),
          drag: 1.1,
          accel: 0.1,
        },
        { size: [1.2, 3.5 + 2 * h(5)], opacity: 0.32, tone: 1 },
      );
    });
    spread(CELL_GRAINS, cell.index * 50, (_k, h) => {
      const [x, y] = cellPoint(cell, h(0), h(1));
      list.add(
        DUST_KIND.grain,
        {
          origin: [x, y, FACE_Z],
          velocity: [(h(2) - 0.5) * 0.8, 0.3 * (h(3) - 0.5), 0.5 + 1.1 * h(4)],
          start: cell.release + 0.3 * h(5),
          life: fallS(y) + 0.3,
          accel: -GRAVITY,
        },
        { size: [0.05 + 0.08 * h(6), 0.05 + 0.08 * h(6)], opacity: 0.95 },
      );
    });
  });
}

function trail(list: DustList, clod: Clod): void {
  const slab = clod.kind === CLOD_KIND.slab;
  const steps = slab ? SLAB_TRAIL : CHUNK_TRAIL;
  spread(steps, clod.seed * 17 + 7000, (k, h) => {
    const since = clod.tipS + ((k + 0.5) / steps) * clod.landS * 0.9;
    const at = clodPose(clod, since, heapScale(0));
    const width = slab ? clod.size[0] * 0.35 : 0.2;
    list.add(
      DUST_KIND.puff,
      {
        origin: [at.x + (h(1) - 0.5) * width, at.y + 0.3, at.z],
        velocity: [(h(2) - 0.5) * 0.4, 0.5, 0.3],
        start: clod.release + since,
        life: 3 + 1.5 * h(3),
        drag: 1.4,
        accel: 0.1,
      },
      { size: [slab ? 0.6 : 0.3, (slab ? 2 : 1.1) + h(4)], opacity: slab ? 0.24 : 0.18, tone: 1.1 },
    );
  });
}

function impact(list: DustList, clod: Clod): void {
  const slab = clod.kind === CLOD_KIND.slab;
  const heavy = slab ? Math.min(1.2, clod.size[0] / 2) : 0.15;
  const pose = clodPose(clod, clod.tipS + clod.landS, heapScale(0));
  const land = clod.release + clod.tipS + clod.landS;
  spread(Math.round(2 + 7 * heavy), clod.seed * 53, (k, h) => {
    const rising = k % 4 === 0;
    const angle = Math.PI * (0.05 + 0.9 * h(1));
    const speed = (1.5 + 4 * h(2)) * (0.5 + heavy);
    const velocity: Xyz = rising
      ? [Math.cos(angle) * 1.2, 2.5 + 2 * h(3), 0.6]
      : [Math.cos(angle) * speed, 0.5 * h(3), Math.sin(angle) * speed];
    list.add(
      DUST_KIND.puff,
      {
        origin: [pose.x, clod.landY + 0.2, pose.z + 0.3],
        velocity,
        start: land + 0.03 * k,
        life: 6 + 4 * h(4),
        drag: 0.8 + 0.6 * h(5),
        accel: rising ? 0.2 : 0.05,
      },
      {
        size: [1.2 + heavy, 3.5 + 3.5 * h(7) * (0.5 + heavy)],
        opacity: 0.38 + 0.2 * heavy,
        aspect: rising ? 1 : 1.4,
        tone: rising ? 0.95 : 0.8,
      },
    );
  });
}

function floorRoll(list: DustList): void {
  spread(70, 9500, (_k, h) =>
    list.add(
      DUST_KIND.puff,
      {
        origin: [(h(1) - 0.5) * 8, FLOOR + 0.6 + 1.2 * h(10), 1.5 + 2.5 * h(2)],
        velocity: [(h(3) - 0.5) * 4, 0, 2.5 + 4 * h(4)],
        start: MOMENTS.firstFall + 1.6 + 10 * h(5),
        life: 10 + 4 * h(6),
        drag: 0.35 + 0.15 * h(7),
        accel: 0.03,
      },
      { size: [2.5, 5 + 4 * h(8) ** 2], opacity: 0.45, aspect: 1.4 + 0.6 * h(9), tone: 0.75 },
    ),
  );
}

function rollFronts(list: DustList): void {
  SLUMP_WAVES_S.forEach((wave, w) =>
    spread(14, 9600 + w * 97, (_k, h) => {
      const angle = Math.PI * (0.15 + 0.7 * h(1));
      const speed = 5 + 3 * h(2);
      list.add(
        DUST_KIND.puff,
        {
          origin: [(h(3) - 0.5) * 6, FLOOR + 1, 2 + 1.5 * h(4)],
          velocity: [Math.cos(angle) * speed * 0.6, 0.4, Math.sin(angle) * speed],
          start: wave + 0.6 * h(5),
          life: 9 + 3 * h(6),
          drag: 0.4 + 0.15 * h(7),
          accel: 0.08,
        },
        { size: [3, 6.5 + 2 * h(8)], opacity: 0.38, aspect: 1.2 + 0.3 * h(9), tone: 0.85 },
      );
    }),
  );
}

function billows(list: DustList): void {
  spread(56, 9900, (_k, h) =>
    list.add(
      DUST_KIND.puff,
      {
        origin: [(h(1) - 0.5) * 12, FLOOR + 1 + 6 * h(2) ** 1.5, 0.8 + 3 * h(3)],
        velocity: [(h(4) - 0.5) * 1.2, 0.6, 0.8 + 1.4 * h(5)],
        start: GROUND_GONE - 0.5 + 3.5 * h(6) ** 1.3,
        life: 10 + 4 * h(7),
        drag: 0.8,
        accel: 0.15,
      },
      { size: [4.5, 8.5 + 2 * h(8)], opacity: 0.3, aspect: 1.1, tone: 0.95 },
    ),
  );
}

function topEdge(list: DustList): void {
  spread(30, 9300, (_k, h) =>
    list.add(
      DUST_KIND.puff,
      {
        origin: [(h(1) - 0.5) * 16, FLOOR + 9 + 5 * h(2), 1 + 6 * h(3)],
        velocity: [0.2, 0.3, 0.3],
        start: GROUND_GONE + 0.5 + 4.5 * h(4),
        life: 9 + 3 * h(5),
        drag: 1,
        accel: 0.05,
      },
      { size: [3, 5.5 + h(6)], opacity: 0.14, tone: 1.2 },
    ),
  );
}

function haze(list: DustList): void {
  spread(14, 9700, (_k, h) =>
    list.add(
      DUST_KIND.puff,
      {
        origin: [(h(1) - 0.5) * 18, FLOOR + 4 + 10 * h(2), 2 + 12 * h(3)],
        velocity: [0, 0.05, 0.1],
        start: GROUND_GONE + 5 * h(4),
        life: 18 + 6 * h(5),
        drag: 1,
      },
      { size: [10, 15 + 3 * h(6)], opacity: 0.07, tone: 1.15 },
    ),
  );
}

export function cloudDust(
  list: DustList,
  cells: readonly Cell[],
  clods: readonly Clod[],
  layers: CloudLayers,
): void {
  releases(list, cells);
  clods.forEach((clod) => {
    if (clod.kind === CLOD_KIND.crumb) return;
    trail(list, clod);
    impact(list, clod);
  });
  floorRoll(list);
  rollFronts(list);
  billows(list);
  topEdge(list);
  if (layers.haze) haze(list);
}
