import { BoxGeometry, BufferAttribute, CylinderGeometry, SphereGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { SATELLITE } from '../../model/layout';
import type { Point } from '../../ids';
import { block, bowl, joined, painted, rod } from './build';

export const WING = {
  root: SATELLITE.bodyLengthM / 2 + 0.75,
  folds: 16,
  thickness: 0.07,
  width: SATELLITE.wingWidthM,
} as const;

export const FOLD_LENGTH = (SATELLITE.spanM / 2 - WING.root) / WING.folds;

const TONES = {
  hull: '#e3e8ee',
  edge: '#9aa4b1',
  tile: '#434e60',
  tileFrame: '#c3ccd6',
  foil: '#d9a441',
  dark: '#20252e',
  bowl: '#f4f6f8',
  lens: '#9fe4ff',
  strut: '#a9b2bd',
  cells: '#ffffff',
} as const;

const HALF = { length: SATELLITE.bodyLengthM / 2, width: SATELLITE.bodyWidthM / 2, tall: 0.17 };

const TILES: readonly (readonly [x: number, z: number, wide: number, deep: number])[] = [
  [-1.08, -0.42, 1.5, 1.1],
  [0.62, -0.42, 1.5, 1.1],
  [-1.32, 0.72, 1.02, 0.84],
  [-0.16, 0.72, 1.02, 0.84],
  [1, 0.72, 1.02, 0.84],
];

const BOWLS: readonly Point[] = [
  [-1.62, 0.5, -1.36],
  [1.72, 0.5, -0.86],
  [1.72, 0.5, 0.3],
];

const LASERS: readonly Point[] = [
  [-1.9, 0.17, 1.36],
  [1.9, 0.17, 1.36],
  [0.2, 0.17, -1.42],
];

function laserHead([x, y, z]: Point): BufferGeometry[] {
  const outward = Math.sign(z);
  return [
    painted(new CylinderGeometry(0.2, 0.24, 0.26, 12).translate(x, y + 0.13, z), TONES.dark),
    painted(new SphereGeometry(0.2, 12, 8).translate(x, y + 0.36, z), TONES.foil),
    rod(TONES.dark, [x, y + 0.36, z], [x, y + 0.42, z + 0.34 * outward], 0.13, { sides: 10 }),
    rod(TONES.lens, [x, y + 0.42, z + 0.33 * outward], [x, y + 0.425, z + 0.36 * outward], 0.1, {
      sides: 10,
    }),
  ];
}

function dish([x, y, z]: Point): BufferGeometry[] {
  return [
    rod(TONES.edge, [x, 0.1, z], [x, y, z], 0.06),
    bowl(TONES.bowl, [x, y + 0.05, z], [0.25 * Math.sign(x), 1, 0.35], 0.4),
    rod(TONES.dark, [x, y + 0.05, z], [x + 0.08 * Math.sign(x), y + 0.42, z + 0.13], 0.03),
  ];
}

function tile([x, z, wide, deep]: (typeof TILES)[number]): BufferGeometry[] {
  return [
    block(TONES.tileFrame, [x, HALF.tall + 0.02, z], [wide, 0.04, deep]),
    block(TONES.tile, [x, HALF.tall + 0.045, z], [wide - 0.1, 0.03, deep - 0.1]),
  ];
}

function bus(): BufferGeometry[] {
  const { length, width, tall } = HALF;
  return [
    block(TONES.hull, [0, 0, 0], [2 * length, 2 * tall, 2 * width]),
    block(TONES.edge, [0, -0.02, 0], [2 * length + 0.06, 0.1, 2 * width + 0.06]),
    block(TONES.foil, [0, -tall - 0.05, 0], [2 * length - 0.5, 0.1, 2 * width - 0.5]),
    ...TILES.flatMap(tile),
    ...BOWLS.flatMap(dish),
    ...LASERS.flatMap(laserHead),
  ];
}

function yoke(side: number): BufferGeometry[] {
  const from = HALF.length * side;
  const to = WING.root * side;
  return [
    rod(TONES.strut, [from, 0, -0.5], [to, 0, -1.7], 0.05),
    rod(TONES.strut, [from, 0, 0.5], [to, 0, 1.7], 0.05),
    rod(TONES.strut, [from, 0, 0], [to, 0, 0], 0.08, { sides: 8 }),
  ];
}

function wing(side: number): BufferGeometry {
  const length = FOLD_LENGTH * WING.folds;
  const geometry = new BoxGeometry(length, WING.thickness, WING.width, WING.folds, 1, 1);
  return painted(geometry.translate(side * (WING.root + length / 2), 0, 0), TONES.cells);
}

function marked(geometry: BufferGeometry, isWing: boolean): BufferGeometry {
  const { count } = geometry.getAttribute('position');
  const flags = new Float32Array(count).fill(Number(isWing));
  return geometry.setAttribute('aWing', new BufferAttribute(flags, 1));
}

export function wingsGeometry(): BufferGeometry {
  return joined([
    ...[-1, 1].map((side) => marked(wing(side), true)),
    ...[-1, 1].flatMap(yoke).map((part) => marked(part, false)),
  ]);
}

export function busGeometry(): BufferGeometry {
  return joined(bus().map((part) => marked(part, false)));
}

export function satelliteGeometry(): BufferGeometry {
  return joined([busGeometry(), wingsGeometry()]);
}

export function foldedGeometry(): BufferGeometry {
  const { length, width, tall } = HALF;
  const pack = (side: number) =>
    block('#2b3f73', [side * (length - 0.32), 0.03, 0], [0.5, 2 * tall + 0.06, 2 * width - 0.1]);
  const rim = [-1, 1].map((side) =>
    block(TONES.edge, [0, 0, side * width], [2 * length, 0.12, 0.05]),
  );
  return joined(
    [
      block(TONES.hull, [0, 0, 0], [2 * length, 2 * tall, 2 * width]),
      ...TILES.flatMap(tile),
      pack(-1),
      pack(1),
      ...rim,
      ...[-1, 1].map((side) => block(TONES.foil, [side * 0.9, 0, width + 0.01], [0.7, 0.2, 0.04])),
      ...[-1, 1].map((side) =>
        block(TONES.dark, [side * 0.25, 0, width + 0.01], [0.3, 0.16, 0.05]),
      ),
      ...[-1.6, 1.6].map((x) => block(TONES.dark, [x, 0, -width - 0.01], [0.4, 0.18, 0.05])),
    ].map((part) => marked(part, false)),
  );
}

export function engineGeometry(): BufferGeometry {
  return joined([
    rod(TONES.edge, [0, 0, 0], [0, 0.18, 0], 0.2, { sides: 14 }),
    rod(TONES.dark, [0, 0.18, 0], [0, 0.42, 0], 0.24, { sides: 18, tip: 0.3 }),
    rod('#cfd6de', [0, 0.4, 0], [0, 0.46, 0], 0.31, { sides: 18 }),
    rod('#b9a6ff', [0, 0.455, 0], [0, 0.47, 0], 0.22, { sides: 18 }),
  ]);
}
