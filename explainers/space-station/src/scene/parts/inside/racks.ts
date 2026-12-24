import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import type { Look } from '../../geometry/bin';
import { between, pick } from '../fittings';
import type { CabinPen } from './cabinBin';
import { RACK_DEPTH, RACK_WIDTH } from './cabins';
import { GLOW, ROOM_TONE } from './tones';

export type RackKind = 'express' | 'stowage' | 'systems' | 'science' | 'quarters';

const RACK_HEIGHT = 2.04;
const POST = 0.034;
const INNER = RACK_WIDTH - POST * 2 - 0.02;
const SCREEN = 0.5;
const WINDOW = 0.3;
const TRACK_STEP = 0.06;

interface Rack {
  readonly pen: CabinPen;
  readonly random: Random;
  readonly circuit: number;
}

type Rect = readonly [x: number, y: number, wide: number, tall: number];

function panel(
  { pen, random, circuit }: Rack,
  look: Look,
  [x, y, wide, tall]: Rect,
  out: number,
  thick = 0.03,
): void {
  pen.lit(0, circuit).box(look, [x, y, out - thick / 2], [wide, tall, thick], {
    soft: 0.006,
    shade: between(random, 0.93, 1.02),
  });
}

function dots(rack: Rack, [x, y, wide, tall]: Rect, out: number, count: number): void {
  const bin = rack.pen.lit();
  for (let i = 0; i < count; i += 1)
    bin.box(
      pick(rack.random, [ROOM_TONE.velcro, ROOM_TONE.velcro, ROOM_TONE.white, ROOM_TONE.label]),
      [
        x + (rack.random() - 0.5) * wide * 0.86,
        y + (rack.random() - 0.5) * tall * 0.86,
        out + 0.002,
      ],
      [between(rack.random, 0.025, 0.05), between(rack.random, 0.015, 0.03), 0.004],
    );
}

function lamps(
  { pen, random, circuit }: Rack,
  [x, y, wide]: Rect,
  out: number,
  count: number,
): void {
  const bin = pen.lit(SCREEN, circuit);
  for (let i = 0; i < count; i += 1)
    bin.box(
      pick(random, [GLOW.green, GLOW.green, GLOW.amber]),
      [x + ((i + 0.5) / count - 0.5) * wide, y, out + 0.004],
      [0.014, 0.014, 0.008],
    );
}

function grille(rack: Rack, [x, y, wide, tall]: Rect, out: number): void {
  const bin = rack.pen.lit();
  bin.box(ROOM_TONE.grille, [x, y, out + 0.004], [wide, tall, 0.012]);
  const across = Math.max(2, Math.round(wide / 0.034));
  const up = Math.max(2, Math.round(tall / 0.034));
  for (let i = 0; i < across; i += 1)
    for (let k = 0; k < up; k += 1)
      bin.box(
        ROOM_TONE.mesh,
        [
          x + ((i + 0.5) / across - 0.5) * wide * 0.94,
          y + ((k + 0.5) / up - 0.5) * tall * 0.94,
          out + 0.011,
        ],
        [0.021, 0.021, 0.004],
      );
}

export function handBar(pen: CabinPen, from: ScenePoint, to: ScenePoint, out: ScenePoint): void {
  const lift = 0.055;
  const raised = ([x, y, z]: ScenePoint): ScenePoint => [
    x + out[0] * lift,
    y + out[1] * lift,
    z + out[2] * lift,
  ];
  const bin = pen.lit();
  bin.strut(ROOM_TONE.rail, raised(from), raised(to), 0.014, { sides: 8, capped: true });
  for (const at of [from, to]) bin.strut(ROOM_TONE.railFoot, at, raised(at), 0.019, { sides: 8 });
}

function cables(rack: Rack, [x, y, wide, tall]: Rect, count: number): void {
  const { pen, random } = rack;
  const bin = pen.lit();
  for (let i = 0; i < count; i += 1) {
    const end = (): ScenePoint => [x + (random() - 0.5) * wide, y + (random() - 0.5) * tall, 0.01];
    const a = end();
    const b = end();
    const sag = between(random, 0.05, 0.13);
    bin.cable(
      pick(random, [ROOM_TONE.cable, ROOM_TONE.cable, ROOM_TONE.cableBlue, ROOM_TONE.cableBlack]),
      [
        a,
        [(a[0] * 2 + b[0]) / 3 + random() * 0.08, (a[1] * 2 + b[1]) / 3 - 0.06, sag],
        [(a[0] + b[0] * 2) / 3 - random() * 0.08, (a[1] + b[1] * 2) / 3 - 0.09, sag * 0.8],
        b,
      ],
      between(random, 0.004, 0.009),
      5,
    );
  }
}

function utilities(rack: Rack): void {
  const y = -RACK_HEIGHT / 2 + 0.1;
  panel(rack, ROOM_TONE.silver, [0, y, INNER, 0.17], -0.05);
  const bin = rack.pen.lit();
  for (let i = 0; i < 7; i += 1)
    bin.strut(
      i % 3 === 0 ? ROOM_TONE.black : ROOM_TONE.railFoot,
      [(i / 6 - 0.5) * INNER * 0.86, y, -0.05],
      [(i / 6 - 0.5) * INNER * 0.86, y + 0.01, 0.02],
      0.022,
      { sides: 10, capped: true },
    );
  cables(rack, [0, y + 0.03, INNER * 0.8, 0.08], 4);
}

function express(rack: Rack): void {
  const { pen, random } = rack;
  const [columns, rows, wide, tall] = [2, 4, INNER / 2 - 0.012, 0.3];
  const top = RACK_HEIGHT / 2 - 0.02;
  for (let column = 0; column < columns; column += 1)
    for (let row = 0; row < rows; row += 1) {
      const x = (column - 0.5) * (wide + 0.014);
      const y = top - (row + 0.5) * (tall + 0.012);
      const kind = random();
      const rect: Rect = [x, y, wide, tall];
      const look = kind < 0.45 ? ROOM_TONE.cream : kind < 0.72 ? ROOM_TONE.silver : ROOM_TONE.black;
      const out = kind < 0.45 ? 0 : between(random, -0.02, 0.06);
      panel(rack, look, rect, out, 0.09);
      if (kind < 0.45) {
        dots(rack, rect, out, 3);
        for (const side of [-1, 1])
          pen
            .lit()
            .box(
              ROOM_TONE.railFoot,
              [x + side * wide * 0.4, y - tall * 0.36, out + 0.008],
              [0.05, 0.03, 0.016],
            );
      } else if (kind < 0.72) {
        grille(rack, [x - wide * 0.2, y, wide * 0.4, tall * 0.5], out);
        lamps(rack, [x + wide * 0.25, y + tall * 0.3, wide * 0.3, 0], out, 3);
        pen
          .lit(SCREEN, rack.circuit)
          .box(GLOW.green, [x + wide * 0.25, y, out + 0.003], [wide * 0.32, tall * 0.18, 0.006]);
      } else {
        lamps(rack, [x, y + tall * 0.34, wide * 0.7, 0], out, 5);
        pen
          .lit(SCREEN, rack.circuit)
          .box(GLOW.cool, [x, y - tall * 0.06, out + 0.003], [wide * 0.62, tall * 0.42, 0.006]);
      }
    }
  const drawer = top - rows * (tall + 0.012) - 0.13;
  panel(rack, ROOM_TONE.panel, [0, drawer, INNER, 0.22], 0);
  lamps(rack, [0, drawer + 0.06, INNER * 0.6, 0], 0, 8);
  for (let i = 0; i < 6; i += 1)
    pen
      .lit()
      .strut(
        ROOM_TONE.railFoot,
        [(i / 5 - 0.5) * INNER * 0.8, drawer - 0.04, 0],
        [(i / 5 - 0.5) * INNER * 0.8, drawer - 0.04, 0.035],
        0.021,
        { sides: 10, capped: true },
      );
  cables(rack, [0, 0.1, INNER * 0.8, 1.1], 5);
  panel(rack, ROOM_TONE.panel, [0, drawer - 0.26, INNER, 0.26], -0.01);
  grille(rack, [0.2, drawer - 0.26, 0.3, 0.16], -0.01);
}

function stowage(rack: Rack): void {
  const { pen, random } = rack;
  const doors = random() < 0.5 ? 4 : 3;
  const tall = (RACK_HEIGHT - 0.22) / doors;
  for (let i = 0; i < doors; i += 1) {
    const rect: Rect = [0, RACK_HEIGHT / 2 - 0.02 - (i + 0.5) * tall, INNER, tall - 0.012];
    if (random() < 0.4) {
      for (const side of [-1, 1]) {
        const x = side * INNER * 0.25;
        pen.lit().box(ROOM_TONE.bag, [x, rect[1], 0.02], [INNER * 0.47, tall * 0.88, 0.22], {
          soft: 0.05,
          shade: between(random, 0.86, 1),
        });
        for (const dy of [-0.2, 0.2])
          pen
            .lit()
            .box(ROOM_TONE.shadow, [x, rect[1] + dy * tall, 0.134], [INNER * 0.47, 0.02, 0.008]);
        pen.lit().box(ROOM_TONE.label, [x, rect[1], 0.133], [0.1, 0.05, 0.006]);
      }
    } else {
      panel(rack, random() < 0.7 ? ROOM_TONE.panel : ROOM_TONE.cream, rect, 0);
      dots(rack, rect, 0, 5);
      pen.lit().box(ROOM_TONE.railFoot, [0, rect[1] - tall * 0.34, 0.012], [0.12, 0.022, 0.024]);
    }
  }
}

function systems(rack: Rack): void {
  const { pen, random } = rack;
  const split = between(random, 0.1, 0.35);
  const upper: Rect = [
    0,
    (RACK_HEIGHT / 2 - 0.02 + split) / 2,
    INNER,
    RACK_HEIGHT / 2 - 0.03 - split,
  ];
  const low = -RACK_HEIGHT / 2 + 0.2;
  const lower: Rect = [0, (split + low) / 2, INNER, split - low - 0.012];
  panel(rack, ROOM_TONE.panel, upper, 0);
  panel(rack, ROOM_TONE.panel, lower, 0);
  dots(rack, upper, 0, 5);
  dots(rack, lower, 0, 6);
  grille(rack, [-0.12, lower[1] - lower[3] * 0.24, 0.52, 0.2], 0);
  const x = between(random, 0.15, 0.3);
  const bin = pen.lit();
  bin.strut(ROOM_TONE.black, [x, upper[1], 0], [x, upper[1], 0.02], 0.085, {
    sides: 20,
    capped: true,
  });
  bin.strut(ROOM_TONE.railFoot, [x, upper[1], 0.018], [x, upper[1], 0.05], 0.045, {
    sides: 12,
    capped: true,
  });
  lamps(rack, [-0.2, upper[1] + upper[3] * 0.28, 0.24, 0], 0, 4);
  bin.box(ROOM_TONE.red, [-0.3, lower[1] + lower[3] * 0.3, 0.003], [0.1, 0.05, 0.006]);
}

function science(rack: Rack): void {
  const { pen, random, circuit } = rack;
  const glow = pick(random, [GLOW.grow, GLOW.cool, GLOW.cool, GLOW.amber]);
  panel(rack, ROOM_TONE.silver, [0, 0.62, INNER, 0.74], 0.02, 0.1);
  pen.lit().box(ROOM_TONE.black, [0, 0.64, 0.024], [INNER * 0.8, 0.5, 0.012]);
  pen.lit(WINDOW, circuit).box(glow, [0, 0.64, 0.032], [INNER * 0.72, 0.42, 0.006]);
  for (const side of [-1, 1])
    pen.lit().strut(ROOM_TONE.railFoot, [side * 0.2, 0.36, 0.02], [side * 0.2, 0.36, 0.06], 0.07, {
      sides: 18,
      capped: true,
    });
  panel(rack, ROOM_TONE.machine, [0, 0.06, INNER, 0.34], 0.03, 0.1);
  lamps(rack, [0, 0.16, INNER * 0.7, 0], 0.03, 9);
  pen.lit(SCREEN, circuit).box(GLOW.green, [-0.2, 0.03, 0.033], [0.24, 0.1, 0.006]);
  panel(rack, ROOM_TONE.panel, [0, -0.42, INNER, 0.58], 0);
  grille(rack, [0.15, -0.5, 0.4, 0.22], 0);
  cables(rack, [0, -0.05, INNER * 0.8, 0.7], 6);
}

function quarters(rack: Rack): void {
  const { pen } = rack;
  for (const side of [-1, 1])
    panel(rack, ROOM_TONE.panel, [side * INNER * 0.33, 0.05, INNER * 0.32, 1.76], 0.02, 0.05);
  pen.lit(0.75, 0).box(GLOW.lamp, [0, 0.08, -0.02], [INNER * 0.33, 1.6, 0.01]);
  pen.lit().box(ROOM_TONE.bagBlue, [0.02, -0.28, 0], [INNER * 0.2, 0.9, 0.05], { soft: 0.02 });
  dots(rack, [INNER * 0.33, 0.1, INNER * 0.3, 1.5], 0.02, 5);
}

const FRONTS: Readonly<Record<RackKind, (rack: Rack) => void>> = {
  express,
  stowage,
  systems,
  science,
  quarters,
};

export function rackFront(pen: CabinPen, random: Random, kind: RackKind, circuit: number): void {
  const rack: Rack = { pen, random, circuit };
  const bin = pen.lit();
  bin.box(ROOM_TONE.gap, [0, 0, -RACK_DEPTH / 2 - 0.06], [RACK_WIDTH, RACK_HEIGHT, RACK_DEPTH]);
  for (const side of [-1, 1]) {
    const x = side * (RACK_WIDTH / 2 - POST / 2);
    bin.box(ROOM_TONE.post, [x, 0, -0.01], [POST, RACK_HEIGHT, 0.05]);
    for (let y = -RACK_HEIGHT / 2 + 0.05; y < RACK_HEIGHT / 2; y += TRACK_STEP)
      bin.box(ROOM_TONE.holes, [x, y, 0.016], [0.012, 0.026, 0.002]);
  }
  FRONTS[kind](rack);
  if (kind !== 'quarters') utilities(rack);
}

export function laptop(pen: CabinPen): void {
  const bin = pen.lit();
  const lean = -0.32;
  bin.box(ROOM_TONE.black, [0, 0, 0], [0.34, 0.018, 0.25], { soft: 0.006 });
  bin.box(ROOM_TONE.holes, [0, 0.011, -0.02], [0.3, 0.004, 0.13]);
  bin.box(ROOM_TONE.black, [0, 0.118, -0.16], [0.34, 0.23, 0.014], {
    turn: [lean, 0, 0],
    soft: 0.005,
  });
  pen.lit(SCREEN).box(GLOW.screen, [0, 0.12, -0.1515], [0.31, 0.19, 0.004], {
    turn: [lean, 0, 0],
  });
  const text = pen.lit(SCREEN * 1.5);
  for (const [x, y, wide, tall] of [
    [-0.08, 0.17, 0.12, 0.012],
    [-0.08, 0.145, 0.09, 0.008],
    [-0.08, 0.125, 0.11, 0.008],
    [0.08, 0.13, 0.1, 0.08],
    [-0.05, 0.075, 0.18, 0.02],
  ] as const)
    text.box(GLOW.text, [x, y, -0.1475 - (y - 0.12) * Math.tan(-lean)], [wide, tall, 0.002], {
      turn: [lean, 0, 0],
    });
  bin.strut(ROOM_TONE.railFoot, [0.05, -0.01, 0.02], [0.12, -0.16, -0.12], 0.012, { sides: 8 });
  bin.strut(ROOM_TONE.railFoot, [0.12, -0.16, -0.12], [0.16, -0.2, -0.34], 0.012, { sides: 8 });
}
