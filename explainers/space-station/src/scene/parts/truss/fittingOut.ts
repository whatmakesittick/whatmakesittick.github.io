import type { Random } from '@core/random';
import { toScene } from '../../../model/frame';
import type { ScenePoint } from '../../../model/frame';
import { PUMP_MODULE, TRUSS } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { between, handrail, offset, pick } from '../fittings';
import { TONES } from '../moduleLooks';
import { NIGHT_LAMPS } from '../spaceShader';
import type { Bins } from './bins';
import { HALF_HEIGHT, OPEN_BAY, HALF_WIDTH } from './hexFrame';

const RAIL = { x: 1.16, y: 1.44, width: 0.16, height: 0.3 } as const;
const TRAY = { drop: 0.26, width: 0.2, height: 0.2 } as const;
const PIPES = [0.62, 0.74, 0.88] as const;

const TENT_RAILS = [
  [0.1, -4.6, -3.1],
  [-0.8, -1.4, 0.6],
  [0.15, 2.2, 3.8],
] as const;

export function centreTent(b: Bins, random: Random): void {
  const panels = 8;
  const reach = 5.4;
  for (let i = 0; i < panels; i += 1) {
    const z = -reach + ((i + 0.5) * reach * 2) / panels;
    const lean = 0.16 + 0.05 * random();
    for (const side of [-1, 1])
      b.cloth.box(
        LOOKS.warmWhite,
        [-0.35 + side * 0.62, HALF_HEIGHT + 0.3 + 0.12 * random(), z],
        [1.3, 0.07, (reach * 2) / panels + 0.05],
        {
          soft: 0.035,
          turn: [0, 0, -side * lean],
          shade: between(random, 0.9, 1.04),
          uv: [0.42, 0.42],
          uvOffset: [random(), random()],
        },
      );
  }
  for (const z of [-reach, reach])
    b.cloth.box(LOOKS.ivory, [-0.35, HALF_HEIGHT + 0.25, z], [2.1, 0.5, 0.5], {
      soft: 0.12,
      uv: [0.42, 0.42],
      shade: 0.9,
    });
  for (const [x, from, to] of TENT_RAILS)
    handrail(b.fine, [x, HALF_HEIGHT + 0.42, from], [x, HALF_HEIGHT + 0.42, to], [0, 1, 0]);
}

export function railCar(b: Bins, bay: Bins, random: Random): void {
  const reach = TRUSS.alphaFrame.to - 0.6;
  for (const y of [-RAIL.y, RAIL.y]) {
    b.metal.box(LOOKS.warmWhite, [RAIL.x, y, 0], [RAIL.width, RAIL.height, reach * 2]);
    b.metal.box(LOOKS.machined, [RAIL.x + 0.12, y + 0.12, 0], [0.1, 0.05, reach * 2]);
    b.metal.box(LOOKS.machined, [RAIL.x + 0.12, y - 0.12, 0], [0.1, 0.05, reach * 2]);
    const tray = y - Math.sign(y) * TRAY.drop;
    b.metal.box(LOOKS.greyPaint, [RAIL.x - 0.02, tray, 0], [TRAY.width, TRAY.height, reach * 2], {
      shade: 0.72,
    });
    b.metal.strut(LOOKS.tan, [RAIL.x + 0.1, tray, -reach], [RAIL.x + 0.1, tray, reach], 0.035);
    for (let z = -reach; z <= reach; z += 1.14) {
      b.metal.box(LOOKS.aluminium, [RAIL.x - 0.2, y, z], [0.34, 0.3, 0.09]);
      if (random() < 0.45)
        b.fine.box(
          pick(random, [LOOKS.darkMetal, LOOKS.aluminium, LOOKS.black]),
          [RAIL.x + 0.085, y + between(random, -0.06, 0.06), z + between(random, 0.2, 0.9)],
          [0.03, between(random, 0.05, 0.12), between(random, 0.06, 0.3)],
        );
    }
  }
  PIPES.forEach((y, i) => {
    const look = i % 3 === 0 ? LOOKS.cable : i % 3 === 1 ? LOOKS.aluminium : LOOKS.tan;
    const x = HALF_WIDTH + 0.22;
    const run = ({ metal }: Bins, from: number, to: number): void => {
      metal.strut(look, [x, y, from], [x, y, to], 0.04 + (i % 2) * 0.025, { sides: 6 });
    };
    run(b, -reach, -OPEN_BAY.to);
    run(bay, -OPEN_BAY.to, -OPEN_BAY.from);
    run(b, -OPEN_BAY.from, reach);
  });
}

export function lamps(b: Bins): void {
  for (const [x, , z] of NIGHT_LAMPS.filter(([, y]) => y > HALF_HEIGHT)) {
    const foot: ScenePoint = [Math.sign(x) * HALF_WIDTH, HALF_HEIGHT, z];
    const head: ScenePoint = [x * 0.8, HALF_HEIGHT + 0.55, z];
    b.metal.strut(LOOKS.aluminium, foot, head, 0.04);
    b.metal.box(LOOKS.darkMetal, head, [0.2, 0.16, 0.34]);
    b.metal.box(TONES.lamp, offset(head, [0, -0.09, 0]), [0.15, 0.03, 0.28]);
  }
}

export function antennas(b: Bins): void {
  const spots: readonly (readonly [number, number, number])[] = [
    [0.4, 5.2, 1.7],
    [-0.3, -4.1, 1.2],
    [0.5, 11.8, 1.5],
    [-0.4, -12.6, 1.9],
    [0.3, -17.9, 1.1],
    [0.2, 17.4, 1.3],
  ];
  spots.forEach(([x, z, tall]) => {
    b.metal.strut(LOOKS.aluminium, [x, HALF_HEIGHT, z], [x, HALF_HEIGHT + tall, z], 0.05);
    b.metal.strut(
      LOOKS.warmWhite,
      [x, HALF_HEIGHT + tall, z],
      [x, HALF_HEIGHT + tall + 0.5, z],
      0.16,
      {
        sides: 10,
        endRadius: 0.08,
        capped: true,
      },
    );
    b.metal.box(LOOKS.black, [x + 0.12, HALF_HEIGHT + tall * 0.75, z + 0.1], [0.24, 0.16, 0.2]);
  });
}

export function particleDetector(b: Bins, z: number): void {
  const base = HALF_HEIGHT + 0.35;
  const from: ScenePoint = [0.1, base, z];
  const to: ScenePoint = [0.1, base + 1, z];
  b.cloth.revolve(
    LOOKS.warmWhite,
    from,
    to,
    [
      [0.4, 1.2],
      [0.5, 1.9],
      [2.3, 2.05],
      [2.6, 1.7],
      [2.9, 1.65],
      [3.1, 1.1],
      [3.1, 0],
    ],
    8,
    { uv: [5, 2] },
  );
  b.metal.revolve(
    LOOKS.black,
    from,
    to,
    [
      [3.12, 0.45],
      [3.13, 0],
    ],
    14,
  );
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const x = Math.cos(angle);
    const dz = Math.sin(angle);
    b.metal.strut(
      LOOKS.aluminium,
      [0.1 + x * 0.9, HALF_HEIGHT, z + dz * 0.9],
      [0.1 + x * 2.1, base + 1.2, z + dz * 2.1],
      0.06,
    );
    b.metal.box(
      i % 2 ? LOOKS.machined : LOOKS.warmWhite,
      [0.1 + x * 2.15, base + 1.5, z + dz * 2.15],
      [0.35, 1.5, 0.7],
      { turn: [0, -angle, 0], shade: 0.9 },
    );
  }
}

export function tanks(b: Bins, bay: Bins, sign: number): void {
  const z = (a: number): number => sign * a;
  b.cloth.box(LOOKS.warmWhite, [-1.25, 1.35, z(17.9)], [1.17, 1.4, 2.01], {
    soft: 0.12,
    uv: [0.45, 0.45],
  });
  b.cloth.box(LOOKS.warmWhite, [-1.15, -1.5, z(18.3)], [0.91, 0.76, 1.63], {
    soft: 0.1,
    uv: [0.45, 0.45],
  });
  const [px, py, pz] = toScene(PUMP_MODULE.centre);
  const [sx, sy, sz] = toScene(PUMP_MODULE.size);
  bay.cloth.box(
    LOOKS.ivory,
    [px, py, sign * Math.abs(pz)],
    [Math.abs(sx), Math.abs(sy), Math.abs(sz)],
    { soft: 0.08, uv: [0.5, 0.5] },
  );
}
