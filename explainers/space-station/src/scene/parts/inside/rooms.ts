import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import { pose } from '../../geometry/bin';
import { pick } from '../fittings';
import type { CabinId } from '../cut';
import type { CabinPen } from './cabinBin';
import { RACK_WIDTH, ROOM_HALF_WIDTH } from './cabins';
import type { Cabin } from './cabins';
import { hullOpening, wallWithDoor } from './layers';
import { handBar, laptop, rackFront } from './racks';
import type { RackKind } from './racks';
import { GLOW, ROOM_TONE } from './tones';

const QUARTER = Math.PI / 2;
const SEED = 412;
const LAMP_SHINE = 1.5;
const LAMPS_KEPT = 3;
const LAMPS_OFF = 0.2;
const WALL_THICK = 0.04;
const HATCH = 0.64;
const DOOR = { half: HATCH, corner: 0.2, deep: 0.2 } as const;
const LAST_OFF = 0.94;
const FIRST_OFF = 0.08;

const FAR_WALL_RACKS: Readonly<Record<CabinId, readonly (RackKind | null)[]>> = {
  harmony: ['systems', 'quarters'],
  destiny: ['express', 'science', null, 'express', null, 'science', 'express'],
  columbus: ['science', 'express', null, 'science'],
  kibo: ['express', 'science', null, 'express'],
};
const USUAL: readonly RackKind[] = ['stowage', 'systems', 'stowage', 'express'];
const ALWAYS_ON: readonly RackKind[] = ['quarters', 'systems'];

function circuitOf(random: Random, kind: RackKind): number {
  if (ALWAYS_ON.includes(kind)) return 0;
  return FIRST_OFF + (LAST_OFF - FIRST_OFF) * random();
}

function endWall(pen: CabinPen, along: number, sense: 1 | -1, radius: number): void {
  const bin = pen.lit();
  const thick = sense * WALL_THICK;
  for (const geometry of wallWithDoor(along - thick / 2, sense, radius, DOOR)) {
    bin.add(geometry, ROOM_TONE.panel);
    geometry.dispose();
  }
  for (const turn of [0, 1, 2, 3])
    bin.box(
      ROOM_TONE.post,
      [
        along - thick,
        Math.cos(turn * QUARTER) * (HATCH + 0.05),
        Math.sin(turn * QUARTER) * (HATCH + 0.05),
      ],
      [0.05, turn % 2 ? HATCH * 1.7 : 0.05, turn % 2 ? 0.05 : HATCH * 1.7],
    );
  bin.box(ROOM_TONE.hatch, [along + sense * 0.16, 0, 0], [0.05, HATCH * 2, HATCH * 2], {
    soft: 0.02,
  });
  bin.strut(
    ROOM_TONE.gap,
    [along + sense * 0.12, 0.12, 0],
    [along + sense * 0.135, 0.12, 0],
    0.12,
    { sides: 20, capped: true },
  );
  for (const z of [-1, 1])
    handBar(
      pen,
      [along - sense * WALL_THICK * 0.5, -0.5, z * (HATCH + 0.1)],
      [along - sense * WALL_THICK * 0.5, 0.5, z * (HATCH + 0.1)],
      [-sense, 0, 0],
    );
}

function lampStrips(pen: CabinPen, from: number, to: number): void {
  const count = Math.max(1, Math.round((to - from) / 1.4));
  const step = (to - from) / count;
  for (let i = 0; i < count; i += 1) {
    const x = from + (i + 0.5) * step;
    pen.lit().box(ROOM_TONE.panel, [x, 1.13, 1.02], [step * 0.72, 0.09, 0.16], {
      turn: [0.75, 0, 0],
      soft: 0.01,
    });
    pen
      .lit(LAMP_SHINE, i % LAMPS_KEPT === 0 ? 0 : LAMPS_OFF + i * 0.09)
      .box(GLOW.lamp, [x, 1.09, 0.98], [step * 0.66, 0.02, 0.11], {
        turn: [0.75, 0, 0],
      });
  }
}

function standoffs(pen: CabinPen, from: number, to: number): void {
  const bin = pen.lit();
  const middle = (from + to) / 2;
  for (const [y, z, turn] of [
    [-1.13, 1.13, -QUARTER / 2],
    [-1.13, -1.13, QUARTER / 2],
    [1.2, 1.2, QUARTER / 2],
  ])
    bin.box(ROOM_TONE.post, [middle, y, z], [to - from, 0.03, 0.24], {
      turn: [turn, 0, 0],
      shade: 0.9,
    });
}

function rowOf(pen: CabinPen, random: Random, cabin: Cabin, from: number, count: number): void {
  for (let i = 0; i < count; i += 1) {
    const x = from + (i + 0.5) * RACK_WIDTH;
    const kind = FAR_WALL_RACKS[cabin.id][i] ?? pick(random, USUAL);
    rackFront(
      pen.at(pose([x, 0, ROOM_HALF_WIDTH], [0, Math.PI, 0])),
      random,
      kind,
      circuitOf(random, kind),
    );
    const below = random() < 0.62 ? 'stowage' : 'systems';
    rackFront(
      pen.at(pose([x, -ROOM_HALF_WIDTH, 0], [-QUARTER, 0, 0])),
      random,
      below,
      circuitOf(random, below),
    );
  }
  for (let i = 0; i <= count; i += 1) {
    const x = from + i * RACK_WIDTH;
    if (i % 2 === 1)
      handBar(pen, [x, -0.6, ROOM_HALF_WIDTH], [x, 0.55, ROOM_HALF_WIDTH], [0, 0, -1]);
    else
      handBar(pen, [x - 0.4, -ROOM_HALF_WIDTH, 0.55], [x + 0.4, -ROOM_HALF_WIDTH, 0.55], [0, 1, 0]);
  }
}

const LAPTOPS: Readonly<Record<CabinId, readonly ScenePoint[]>> = {
  harmony: [[7.78, 0.34, 0.62]],
  destiny: [
    [-0.4, 0.2, 0.62],
    [2.8, 0.1, 0.64],
  ],
  columbus: [[-5.2, 0.15, 0.62]],
  kibo: [
    [4.6, 0.2, 0.62],
    [6.8, 0.05, 0.64],
  ],
};

export function buildRoom(pen: CabinPen, cabin: Cabin): void {
  const random = seededRandom(SEED + cabin.id.length * 31 + cabin.id.charCodeAt(0));
  const { along } = hullOpening(cabin);
  const [low, high] = [along[0] - 0.02, along[1] + 0.06];
  const count = Math.round((high - low) / RACK_WIDTH);
  const from = (low + high - count * RACK_WIDTH) / 2;
  const radius = cabin.cut.radius - 0.22;
  rowOf(pen, random, cabin, from, count);
  lampStrips(pen, from, from + count * RACK_WIDTH);
  standoffs(pen, low, high);
  endWall(pen, high + 0.1, 1, radius);
  endWall(pen, low - 0.1, -1, radius);
  LAPTOPS[cabin.id].forEach((at) =>
    laptop(pen.on(FIRST_OFF + (LAST_OFF - FIRST_OFF) * random()).at(pose(at, [0.12, Math.PI, 0]))),
  );
}
