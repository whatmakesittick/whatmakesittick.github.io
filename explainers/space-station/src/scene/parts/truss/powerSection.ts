import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import { LOOKS } from '../../finishes';
import type { Bin } from '../../geometry/bin';
import {
  between,
  clutter,
  faceSize,
  handrail,
  harness,
  lattice,
  offset,
  onFace,
  pick,
  sidesOfSquare,
} from '../fittings';
import type { Face } from '../fittings';
import { wrapped } from './bins';
import type { Bins } from './bins';
import { faces, frameRing } from './panels';

const POWER_BOX = { half: 2.25, start: 1.4, length: 5 } as const;

export function powerSection(
  b: Bins,
  sign: number,
  start: number,
  end: number,
  random: Random,
  software: boolean,
): void {
  const { half } = POWER_BOX;
  const z = (a: number): number => sign * a;
  const boxFrom = start + POWER_BOX.start;
  const boxTo = boxFrom + POWER_BOX.length;
  sidesOfSquare(half).forEach(([[x, y], [nx, ny]]) => {
    b.metal.strut(LOOKS.aluminium, [x * 0.5, y * 0.5, z(start)], [x, y, z(boxFrom)], 0.11);
    b.metal.strut(LOOKS.aluminium, [x * 0.5, y * 0.5, z(start)], [nx, ny, z(boxFrom)], 0.075);
    lattice(
      b.metal,
      LOOKS.aluminium,
      [
        [x, y, z(boxFrom)],
        [x, y, z(boxTo)],
        [nx, ny, z(boxTo)],
        [nx, ny, z(boxFrom)],
      ],
      4,
      0.065,
      true,
    );
    b.metal.strut(LOOKS.aluminium, [x, y, z(boxTo)], [x * 0.55, y * 0.55, z(end)], 0.1);
    b.metal.strut(LOOKS.aluminium, [x, y, z(boxTo)], [nx * 0.55, ny * 0.55, z(end)], 0.065);
  });
  frameRing(b.metal, z(boxFrom), half, half, 0.16);
  frameRing(b.metal, z(boxTo), half, half, 0.16);
  frameRing(b.metal, z(end - 0.05), half * 0.55, half * 0.55, 0.14);
  b.metal.box(
    LOOKS.darkMetal,
    [0, 0, z((boxFrom + boxTo) / 2)],
    [half * 1.55, half * 1.55, POWER_BOX.length * 0.96],
    { shade: 0.3 },
  );
  endPlate(b, sign, boxTo - 0.1, random);
  const face = faces(sign, boxFrom, half * 0.9, half * 0.9);
  for (const side of [face.top, face.bottom, face.front, face.back])
    batteries(b, side, random, side !== face.bottom);
  if (software) return;
  for (const side of [face.top, face.bottom, face.front, face.back]) {
    const lifted = { ...side, origin: offset(side.origin, side.out, 0.32) };
    harness(b.fine, random, lifted, POWER_BOX.length, half * 1.5, 7);
  }
  for (const side of [face.top, face.bottom, face.front, face.back])
    clutter(
      b.fine,
      random,
      { ...side, origin: offset(side.origin, side.out, 0.2) },
      POWER_BOX.length,
      half * 1.8,
      34,
    );
  for (const side of [face.top, face.bottom, face.front, face.back])
    clutter(
      b.fine,
      random,
      { ...side, origin: [side.out[0] * half * 0.5, side.out[1] * half * 0.5, z(boxTo + 0.1)] },
      end - boxTo - 0.2,
      half * 0.9,
      10,
    );
}

function endPlate(b: Bins, sign: number, at: number, random: Random): void {
  const { half } = POWER_BOX;
  for (let i = 0; i < 7; i += 1) {
    const size: ScenePoint = [
      between(random, 0.6, 1.5),
      between(random, 0.5, 1.4),
      between(random, 0.12, 0.4),
    ];
    const place = (axis: 0 | 1): number => between(random, -1, 1) * (half * 0.85 - size[axis] / 2);
    const centre: ScenePoint = [place(0), place(1), sign * (at + size[2] / 2)];
    const shade = between(random, 0.7, 1);
    if (random() < 0.5) wrapped(b, random, LOOKS.warmWhite, centre, size, 0.05);
    else b.metal.box(pick(random, [LOOKS.greyPaint, LOOKS.aluminium]), centre, size, { shade });
  }
  for (let i = 0; i < 5; i += 1)
    b.metal.cable(
      LOOKS.cable,
      [
        [between(random, -half, half) * 0.8, between(random, -half, half) * 0.8, sign * (at + 0.1)],
        [between(random, -1, 1), between(random, -1, 1), sign * (at + 0.55)],
        [between(random, -0.6, 0.6), between(random, -0.6, 0.6), sign * (at + 1.3)],
      ],
      0.035,
    );
}

interface BoxTop {
  readonly along: number;
  readonly across: number;
  readonly long: number;
  readonly wide: number;
  readonly thick: number;
}

function batteryFittings(bin: Bin, random: Random, face: Face, top: BoxTop): void {
  const { along, across, long, wide, thick } = top;
  const at = (a: number, c: number, lift: number): ScenePoint =>
    onFace(face, along + a * long, across + c * wide, thick + lift);
  if (random() < 0.7)
    for (const side of [-1, 1])
      bin.box(LOOKS.black, at(side * 0.33, 0.42, 0.02), faceSize(face, 0.14, 0.05, 0.05));
  if (random() < 0.35) {
    const [a, c] = [between(random, -0.25, 0.25), between(random, -0.25, 0.25)];
    bin.strut(LOOKS.machined, at(a, c, 0), at(a, c, between(random, 0.05, 0.14)), 0.05, {
      sides: 8,
      capped: true,
    });
  }
  if (random() < 0.4)
    bin.box(
      pick(random, [LOOKS.aluminium, LOOKS.greyPaint, LOOKS.tan]),
      at(between(random, -0.2, 0.2), between(random, -0.2, 0.2), 0.02),
      faceSize(face, between(random, 0.15, 0.4), between(random, 0.1, 0.3), 0.05),
    );
  if (random() < 0.45) {
    const row = between(random, -0.3, 0.3);
    handrail(bin, at(-0.32, row, 0), at(0.32, row, 0), face.out);
  }
}

const BATTERY = { columns: 5, rows: 4, double: 0.34 } as const;

function batteries(b: Bins, face: Face, random: Random, full: boolean): void {
  const { columns, rows, double } = BATTERY;
  const cell = POWER_BOX.length / columns;
  const wide = ((POWER_BOX.half * 1.75) / rows) * 0.88;
  const across = (row: number): number => ((row - (rows - 1) / 2) * POWER_BOX.half * 1.75) / rows;
  for (let row = 0; row < rows; row += 1) {
    let next = 0;
    while (next < columns) {
      const column = next;
      const places = column < columns - 1 && random() < double ? 2 : 1;
      next += places;
      if (random() > (full ? 0.86 : 0.6)) continue;
      const thick = between(random, 0.2, 0.46);
      const long = cell * (places - 0.1);
      const along = (column + places / 2) * cell;
      const centre = onFace(face, along, across(row), thick / 2);
      const size = faceSize(face, long, wide * between(random, 0.82, 1), thick);
      if (random() < 0.45) wrapped(b, random, LOOKS.warmWhite, centre, size, 0.05);
      else
        b.metal.box(
          pick(random, [LOOKS.greyPaint, LOOKS.warmWhite, LOOKS.aluminium]),
          centre,
          size,
          { shade: between(random, 0.78, 1.02) },
        );
      batteryFittings(b.fine, random, face, { along, across: across(row), long, wide, thick });
    }
  }
}
