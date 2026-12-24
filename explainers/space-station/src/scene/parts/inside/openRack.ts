import { Matrix4, Mesh, Vector3 } from 'three';
import type { Material } from 'three';
import type { Random } from '@core/random';
import { FULL_TURN } from '@core/math';
import type { ScenePoint } from '../../../model/frame';
import type { Bin } from '../../geometry/bin';
import { between, pick } from '../fittings';
import type { PartContext } from '../context';
import { OPEN_RACK_RUNS_ABOVE } from './cabinMaterial';
import { CabinBin, CabinPen } from './cabinBin';
import { ROOM_HALF_WIDTH } from './cabins';
import { coupling, pipe } from './pipes';
import {
  COLD_PLATE,
  HOSE_ROOTS,
  PIPE,
  PUMP_RACK,
  RACK,
  WATER,
  WATER_PUMP,
  inHarmony,
} from './places';
import { GEAR, GLOW, ROOM_TONE } from './tones';

const FRONT = -ROOM_HALF_WIDTH;
const BOTTOM = -1.02;
const TOP = 1;
const ROUND_BACK: readonly (readonly [y: number, z: number])[] = [
  [TOP, -1.38],
  [0.7, -1.7],
  [0.3, -1.88],
  [-0.2, RACK.back],
  [-0.7, -1.84],
  [BOTTOM, -1.6],
];
const POST = 0.03;

const backAt = (y: number): number => {
  const next = ROUND_BACK.findIndex(([height]) => height <= y);
  if (next <= 0) return ROUND_BACK[next === 0 ? 0 : ROUND_BACK.length - 1][1];
  const [high, before] = ROUND_BACK[next - 1];
  const [low, after] = ROUND_BACK[next];
  return before + ((after - before) * (high - y)) / (high - low);
};

function frame(bin: Bin, from: number, to: number, shelves: readonly number[]): void {
  for (const x of [from, to]) {
    bin.box(GEAR.frame, [x, (TOP + BOTTOM) / 2, FRONT - POST / 2], [POST, TOP - BOTTOM, POST]);
    ROUND_BACK.slice(1).forEach(([y, z], i) => {
      const [higher, before] = ROUND_BACK[i];
      bin.strut(GEAR.frame, [x, higher, before], [x, y, z], POST * 0.55, { sides: 6 });
    });
    for (const y of [TOP, ...shelves, BOTTOM])
      bin.box(GEAR.frame, [x, y, (FRONT + backAt(y)) / 2], [POST * 0.8, POST, FRONT - backAt(y)]);
  }
  for (const y of [TOP, ...shelves, BOTTOM])
    for (const z of [FRONT - POST / 2, backAt(y)])
      bin.box(GEAR.frame, [(from + to) / 2, y, z], [to - from, POST * 0.9, POST * 0.7]);
  for (const y of shelves)
    bin.box(
      GEAR.frame,
      [(from + to) / 2, y - 0.012, (FRONT + backAt(y)) / 2],
      [to - from, 0.008, FRONT - backAt(y) - 0.04],
      { shade: 0.7 },
    );
}

const FAN_Y = 0.95;
const FAN_RADIUS = 0.145;
const FANS: readonly ScenePoint[] = [7.62, 8.06].map((x) => [x, FAN_Y, -1.27]);
const STATUS = { x: (RACK.from + RACK.to) / 2, y: 0.86, z: -1.475, shine: 1.6 } as const;

function fanBox(pen: CabinPen): void {
  const bin = pen.lit();
  const middle = (RACK.from + RACK.to) / 2;
  bin.box(GEAR.shell, [middle, FAN_Y - 0.09, -1.27], [0.92, 0.14, 0.38], { soft: 0.012 });
  for (const [x, y, z] of FANS) {
    const radius = FAN_RADIUS;
    bin.strut(ROOM_TONE.gap, [x, y - 0.03, z], [x, y - 0.012, z], radius, {
      sides: 28,
      capped: true,
    });
    for (const wide of [1.06, 0.7, 0.36]) ringWire(bin, [x, y + 0.012, z], radius * wide);
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 8) * FULL_TURN;
      const [dx, dz] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      bin.strut(GEAR.tube, [x - dx, y + 0.012, z - dz], [x + dx, y + 0.012, z + dz], 0.0035);
    }
  }
}

function ringWire(bin: Bin, [x, y, z]: ScenePoint, radius: number): void {
  const count = 28;
  for (let i = 0; i < count; i += 1) {
    const at = (k: number): ScenePoint => [
      x + Math.cos((k / count) * FULL_TURN) * radius,
      y,
      z + Math.sin((k / count) * FULL_TURN) * radius,
    ];
    bin.strut(GEAR.tube, at(i), at(i + 1), 0.0035, { sides: 4 });
  }
}

function fanBlades(pen: CabinPen, radius: number): void {
  const bin = pen.lit();
  const blades = 7;
  bin.strut(GEAR.motor, [0, -0.02, 0], [0, 0.006, 0], radius * 0.3, { sides: 16, capped: true });
  for (let i = 0; i < blades; i += 1) {
    const angle = (i / blades) * FULL_TURN;
    const reach = radius * 0.62;
    bin.box(
      GEAR.fan,
      [Math.cos(angle) * reach, -0.008, Math.sin(angle) * reach],
      [radius * 0.62, 0.006, radius * 0.42],
      { turn: [0.5, -angle, 0] },
    );
  }
}

export function fanMeshes(context: PartContext, material: Material): Mesh[] {
  const bin = new CabinBin();
  fanBlades(new CabinPen(bin, new Matrix4(), false, OPEN_RACK_RUNS_ABOVE), FAN_RADIUS);
  const blades = context.tracker.track(bin.build());
  return FANS.map((at) => {
    const fan = new Mesh(blades, material);
    fan.position.set(...inHarmony(...at));
    return fan;
  });
}

function statusPanel(pen: CabinPen): void {
  const { x, y, z } = STATUS;
  const face = z - 0.012;
  pen.lit().box(ROOM_TONE.black, [x, y, z], [0.62, 0.1, 0.02], { soft: 0.006 });
  const lamps = pen.lit(STATUS.shine);
  lamps.box(GLOW.screen, [x - 0.2, y, face], [0.18, 0.07, 0.006]);
  for (let i = 0; i < 3; i += 1)
    lamps.box(GLOW.text, [x - 0.21, y + 0.018 - i * 0.018, face - 0.004], [0.12, 0.007, 0.004]);
  for (let i = 0; i < 7; i += 1)
    lamps.box(
      i === 5 ? GLOW.amber : GLOW.green,
      [x - 0.05 + i * 0.05, y, face],
      [0.022, 0.022, 0.012],
    );
}

function finnedBox(pen: CabinPen, random: Random): void {
  const { from, to, top, bottom, z } = COLD_PLATE;
  const wide = to - from - 0.1;
  const middle = (from + to) / 2;
  const deep = 0.42;
  const high = top + 0.05;
  const bin = pen.lit();
  bin.box(
    GEAR.box,
    [middle, (high + bottom) / 2 + 0.03, z + deep / 2 + 0.02],
    [wide, high - bottom - 0.06, deep],
    {
      soft: 0.01,
    },
  );
  const fins = 22;
  for (let i = 0; i < fins; i += 1)
    bin.box(
      GEAR.boxFin,
      [middle + ((i + 0.5) / fins - 0.5) * wide * 0.94, high + 0.012, z + deep / 2 + 0.02],
      [0.008, 0.045, deep * 0.9],
    );
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i += 1) {
      const at: ScenePoint = [middle + side * wide * 0.5, high - 0.14 - i * 0.09, z + 0.12];
      bin.strut(GEAR.fitting, at, [at[0] + side * 0.05, at[1], at[2]], 0.022, {
        sides: 10,
        capped: true,
      });
      bin.cable(
        pick(random, [GEAR.wire, GEAR.wire, GEAR.wireDark]),
        [
          [at[0] + side * 0.05, at[1], at[2]],
          [at[0] + side * 0.09, at[1] - 0.12, at[2] + between(random, 0, 0.1)],
          [middle + side * (wide * 0.5 + 0.06), -0.35, z + 0.2],
          [middle + side * (wide * 0.5 + 0.05), -0.95, z + 0.25],
        ],
        0.008,
        5,
      );
    }
  const lamps = pen.lit(1.6);
  for (let i = 0; i < 6; i += 1)
    lamps.box(
      i % 3 === 2 ? GLOW.amber : GLOW.green,
      [middle - wide * 0.4 + i * 0.045, high + 0.006, z + deep + 0.012],
      [0.018, 0.012, 0.012],
    );
}

export function coldPlate(pen: CabinPen): void {
  const { from, to, top, bottom, z, thick } = COLD_PLATE;
  const middle = (from + to) / 2;
  const bin = pen.lit();
  bin.box(
    GEAR.plate,
    [middle, (top + bottom) / 2, z - thick / 2],
    [to - from, top - bottom, thick],
    {
      soft: 0.006,
    },
  );
  for (let i = 0; i < 5; i += 1)
    for (const y of [top - 0.028, bottom + 0.028])
      bin.strut(
        GEAR.fitting,
        [from + 0.04 + (i / 4) * (to - from - 0.08), y, z - thick - 0.012],
        [from + 0.04 + (i / 4) * (to - from - 0.08), y, z - thick],
        0.013,
        { sides: 6, capped: true },
      );
}

function lowerBoxes(pen: CabinPen, random: Random): void {
  const bin = pen.lit();
  const y = -0.62;
  bin.box(GEAR.housing, [RACK.from + 0.28, y, -1.45], [0.42, 0.5, 0.5], { soft: 0.015 });
  bin.box(GEAR.shell, [RACK.from + 0.74, y - 0.02, -1.42], [0.4, 0.44, 0.52], { soft: 0.015 });
  for (let i = 0; i < 7; i += 1)
    bin.cable(
      pick(random, [GEAR.wire, GEAR.wireDark, ROOM_TONE.cableBlue]),
      [
        [RACK.from + 0.08, -0.36 - i * 0.02, -1.72],
        [RACK.from + 0.3 + random() * 0.1, -0.32 - random() * 0.08, -1.78],
        [RACK.from + 0.6 + random() * 0.1, -0.4 - random() * 0.1, -1.78],
        [RACK.to - 0.06, -0.34 - i * 0.03, -1.7],
      ],
      0.009,
      5,
    );
}

export function keyRack(pen: CabinPen, random: Random): void {
  frame(pen.lit(), RACK.from, RACK.to, [0.76, -0.32]);
  fanBox(pen);
  finnedBox(pen, random);
  statusPanel(pen);
  lowerBoxes(pen, random);
}

export function waterPipes(
  pen: CabinPen,
  routes: readonly (readonly ScenePoint[])[],
  toRoom: (point: ScenePoint) => ScenePoint,
): void {
  const bin = pen.lit();
  routes.forEach((route) => pipe(bin, GEAR.tube, route.map(toRoom), PIPE.water, PIPE.bend));
}

export function waterPump(pen: CabinPen, toRoom: (point: ScenePoint) => ScenePoint): void {
  const { x, z, bottom, top, radius } = WATER_PUMP;
  const bin = pen.lit();
  const up = new Vector3(0, 1, 0);
  frame(bin, PUMP_RACK.from, PUMP_RACK.to, [-0.32]);
  bin.box(
    GEAR.plate,
    [(PUMP_RACK.from + PUMP_RACK.to) / 2, 0.2, z + radius + 0.05],
    [PUMP_RACK.to - PUMP_RACK.from - 0.05, 0.95, 0.02],
  );
  bin.strut(GEAR.pump, [x, bottom + 0.05, z], [x, bottom + 0.23, z], radius, {
    sides: 24,
    capped: true,
  });
  bin.strut(GEAR.fitting, [x, bottom + 0.23, z], [x, bottom + 0.255, z], radius * 1.12, {
    sides: 24,
    capped: true,
  });
  bin.strut(GEAR.motor, [x, bottom + 0.255, z], [x, top - 0.05, z], radius * 0.9, {
    sides: 24,
    capped: true,
  });
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * FULL_TURN;
    bin.box(
      GEAR.motor,
      [
        x + Math.cos(angle) * radius * 0.94,
        (bottom + top) / 2 + 0.09,
        z + Math.sin(angle) * radius * 0.94,
      ],
      [0.02, 0.19, 0.006],
      { turn: [0, -angle, 0] },
    );
  }
  for (const y of [bottom, top]) coupling(bin, [x, y, z], up, PIPE.water);
  bin.strut(GEAR.tank, [PUMP_RACK.from + 0.12, -0.16, z], [PUMP_RACK.from + 0.12, 0.3, z], 0.075, {
    sides: 20,
    capped: true,
  });
  bin.box(GEAR.housing, [PUMP_RACK.to - 0.12, -0.62, -1.5], [0.2, 0.3, 0.4], { soft: 0.012 });
  waterPipes(pen, Object.values(WATER), toRoom);
  const ahead = new Vector3(1, 0, 0);
  for (const root of Object.values(HOSE_ROOTS)) coupling(bin, toRoom(root), ahead, PIPE.water);
  cornerPost(bin);
}

function cornerPost(bin: Bin): void {
  const [from, to] = [WALL_END, PUMP_RACK.to];
  for (const [y, z] of [
    [1.42, -0.98],
    [1.02, -1.5],
  ])
    bin.box(GEAR.frame, [(from + to) / 2, y, z], [to - from, 0.028, 0.028]);
  for (let x = from + 0.06; x <= to; x += 0.46) {
    bin.strut(GEAR.frame, [x, 1.42, -0.98], [x, 1.02, -1.5], 0.011, { sides: 6 });
    if (x < HOSE_ROOTS.cold[0]) continue;
    bin.box(GEAR.bracket, [x, 1.3, -1.12], [0.04, 0.07, 0.07]);
    bin.box(GEAR.bracket, [x, 1.12, -1.36], [0.04, 0.07, 0.07]);
  }
}

const WALL_END = 6.86;
