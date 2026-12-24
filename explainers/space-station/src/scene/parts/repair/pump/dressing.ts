import { Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import { block } from '../../../geometry/repair/softBox';
import { drum, pipe, rod, spot, strap } from '../../../geometry/repair/solids';
import type { Point3 } from '../../../geometry/repair/solids';
import { PUMP } from '../dimensions';
import { at, bolt, boltRow, nameplate } from '../hardware';
import type { Parts } from '../looks';
import { TONE } from '../tones';

type Triple = [number, number, number];

const FLOOR = PUMP.base;
const QUARTER = Math.PI / 2;
const WIRES = ['#e4dfd0', '#b9b2a0', '#3b3d42', '#d8cfb4', '#8f959e', '#c26a3a'] as const;
const WIRE = { radius: 0.0042, spread: 0.0085, tie: 0.013 } as const;

function harness(parts: Parts, points: readonly Point3[], wires: number, seed: number): void {
  const random = seededRandom(seed);
  for (let i = 0; i < wires; i += 1) {
    const angle = (i / wires) * FULL_TURN;
    const run = points.map(([x, y, z]): Point3 => {
      const reach = WIRE.spread * (0.7 + random() * 0.7);
      return [
        x + Math.cos(angle) * reach,
        y + Math.sin(angle) * reach,
        z + Math.sin(angle) * reach,
      ];
    });
    parts.add('rubber', pipe(run, WIRE.radius, 6), WIRES[(i + seed) % WIRES.length]);
  }
  points.slice(1, -1).forEach((point, i) => {
    const heading = new Vector3(...points[i + 2]).sub(new Vector3(...points[i])).normalize();
    const [from, to] = [-1, 1].map(
      (side) =>
        heading
          .clone()
          .multiplyScalar(side * 0.006)
          .add(new Vector3(...point))
          .toArray() as Triple,
    );
    parts.add('cloth', rod(from, to, WIRE.tie + WIRE.spread * 0.4, 10), TONE.ivory);
  });
}

export function saddle(parts: Parts, [x, y, z]: Point3, radius: number, turn: number): void {
  const place = spot([x, FLOOR, z], 0, turn);
  const height = y - FLOOR;
  parts.add(
    'metal',
    block(0.03, 0.012, radius * 4.4, 0.003),
    TONE.aluminium,
    at(place, [0, 0.006, 0]),
  );
  parts.add(
    'metal',
    block(0.02, height, radius * 1.5, 0.003),
    TONE.plate,
    at(place, [0, height / 2, 0]),
  );
  parts.add(
    'metal',
    block(0.028, radius * 1.1, radius * 3.5, 0.004),
    TONE.aluminium,
    at(place, [0, height, 0]),
  );
  parts.add(
    'metal',
    strap(
      [
        [0, 0, -1.2],
        [0, 0.85, -0.95],
        [0, 1.22, 0],
        [0, 0.85, 0.95],
        [0, 0, 1.2],
      ].map(([, up, side]): Point3 => [0, height + up * radius, side * radius]),
      0.024,
      0.004,
      [1, 0, 0],
    ),
    TONE.steel,
    place,
  );
  [-1, 1].forEach((side) => {
    bolt(parts, at(place, [0, 0.012, side * radius * 1.8]), 0.0055);
    bolt(parts, at(place, [0, height + radius * 0.55, side * radius * 1.5]), 0.0048);
  });
}

export function sensor(parts: Parts, [x, y, z]: Point3, radius: number, reach: Point3): void {
  const top = y + radius;
  parts.add('metal', drum(0.012, 0.014, 6), TONE.steel, spot([x, top, z]));
  parts.add('metal', drum(0.008, 0.034, 14), TONE.aluminium, spot([x, top + 0.012, z]));
  parts.add(
    'rubber',
    pipe(
      [
        [x, top + 0.044, z],
        [x + reach[0] * 0.3, top + 0.07, z + reach[2] * 0.3],
        [x + reach[0] * 0.8, (top + FLOOR) / 2, z + reach[2] * 0.8],
        [x + reach[0], FLOOR + 0.012, z + reach[2]],
      ],
      0.0032,
      6,
    ),
    WIRES[0],
  );
}

function floorPlate(parts: Parts): void {
  const long = 1.5;
  const wide = 1.16;
  const middle = -0.09;
  parts.add(
    'paint',
    block(long, 0.004, wide, 0.001),
    TONE.ivoryShade,
    spot([middle, FLOOR - 0.008, 0]),
  );
  const seams: readonly (readonly [number, number, number, number])[] = [
    [-0.34, 0, 0.004, wide],
    [0.3, 0, 0.004, wide],
    [middle, -0.34, long, 0.004],
  ];
  seams.forEach(([x, z, w, d]) =>
    parts.add('rubber', block(w, 0.002, d, 0.0004), TONE.dark, spot([x, FLOOR - 0.0052, z])),
  );
  const floor = spot([0, FLOOR - 0.006, 0]);
  [-0.555, -0.37, -0.31, 0.555].forEach((z) =>
    boltRow(parts, floor, [-0.8, 0, z], [0.62, 0, z], 15, 0.005),
  );
  [-0.37, -0.31, 0.27, 0.33].forEach((x) =>
    boltRow(parts, floor, [x, 0, 0.5], [x, 0, -0.25], 8, 0.005),
  );
}

function wiring(parts: Parts): void {
  const y = FLOOR + 0.018;
  harness(
    parts,
    [
      [-0.5, y + 0.05, 0.42],
      [-0.44, y, 0.48],
      [-0.3, y, 0.535],
      [0, y, 0.55],
      [0.32, y, 0.545],
      [0.52, y, 0.5],
      [0.6, y + 0.06, 0.44],
    ],
    7,
    3,
  );
  harness(
    parts,
    [
      [-0.5, y + 0.04, 0.26],
      [-0.42, y, 0.22],
      [-0.38, y, 0.05],
      [-0.36, y, -0.16],
      [-0.3, y, -0.26],
      [-0.1, y, -0.29],
      [0.02, y, -0.32],
      [0.05, y + 0.02, -0.37],
    ],
    5,
    8,
  );
  harness(
    parts,
    [
      [0.02, y, -0.31],
      [0.2, y, -0.345],
      [0.38, y, -0.345],
      [0.52, y, -0.31],
      [0.6, y + 0.05, -0.16],
    ],
    4,
    14,
  );
  harness(
    parts,
    [
      [-0.66, y + 0.06, 0.17],
      [-0.74, y, 0.08],
      [-0.775, y, -0.1],
      [-0.77, y, -0.3],
      [-0.7, y, -0.48],
      [-0.56, y, -0.53],
      [-0.3, y, -0.535],
      [-0.23, y + 0.06, -0.53],
    ],
    5,
    21,
  );
}

function controller(parts: Parts): void {
  const box = spot([-0.66, FLOOR + 0.1, 0.36]);
  const lid = at(box, [0, 0.085, 0]);
  parts.add('paint', block(0.27, 0.012, 0.33, 0.004), TONE.dark, at(lid, [0, 0.003, 0]));
  for (let i = 0; i < 9; i += 1)
    parts.add(
      'metal',
      block(0.2, 0.022, 0.005, 0.001),
      TONE.electric,
      at(lid, [-0.012, 0.018, -0.13 + i * 0.022]),
    );
  nameplate(parts, at(lid, [0, 0.0095, 0.115], -QUARTER), 'J3', 0.07);
  [-0.12, -0.04, 0.04, 0.12].forEach((z, i) => {
    const socket = at(box, [0.15, 0.01, z], 0, 0, -QUARTER);
    parts.add('metal', drum(0.02 - (i % 2) * 0.004, 0.034, 18), TONE.aluminium, socket);
    parts.add('metal', drum(0.024 - (i % 2) * 0.004, 0.008, 6), TONE.steel, socket);
    parts.add(
      'rubber',
      pipe(
        [
          [0.15 + 0.03, 0.01, z],
          [0.23, 0.0, z * 0.9],
          [0.24, -0.06, z * 0.7 - 0.03],
          [0.2, -0.078, z * 0.4 - 0.06],
        ],
        0.0075,
        8,
      ),
      WIRES[(i * 2) % WIRES.length],
      box,
    );
  });
}

export function addDressing(parts: Parts): void {
  floorPlate(parts);
  wiring(parts);
  controller(parts);
}
