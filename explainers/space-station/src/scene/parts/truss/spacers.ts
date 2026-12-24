import type { Random } from '@core/random';
import { TRUSS } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import type { Bin, Look } from '../../geometry/bin';
import { clutter, lattice, sidesOfSquare } from '../fittings';
import type { Bins } from './bins';
import { faces, frameRing, plating } from './panels';

function squareBeam(
  bin: Bin,
  look: Look,
  half: number,
  [from, to]: readonly [number, number],
  thick: number,
): void {
  sidesOfSquare(half).forEach(([[x, y], [nx, ny]]) =>
    lattice(
      bin,
      look,
      [
        [x, y, from],
        [x, y, to],
        [nx, ny, to],
        [nx, ny, from],
      ],
      2,
      thick,
      true,
    ),
  );
}

export function spacer(b: Bins, sign: number, random: Random): void {
  const { from, to } = TRUSS.spacer;
  const half = 1.25;
  const z = (a: number): number => sign * a;
  squareBeam(b.metal, LOOKS.machined, half, [z(from), z(to)], 0.08);
  frameRing(b.metal, z(from + 0.1), half, half, 0.2);
  frameRing(b.metal, z(to - 0.1), half, half, 0.2);
  b.cloth.box(LOOKS.ivory, [0, 0, z((from + to) / 2)], [1.5, 1.4, 2.4], {
    soft: 0.12,
    uv: [0.4, 0.4],
    shade: 0.8,
  });
  const face = faces(sign, from, half, half);
  plating(b, face, random, to - from, half);
  clutter(b.fine, random, face.top, to - from, 2, 12);
  clutter(b.fine, random, face.bottom, to - from, 2, 12);
}

export const POWER_SPACER_LENGTH = 2.6;
const OVERLAP = 0.1;

export function powerSpacer(b: Bins, sign: number, random: Random): void {
  const { from } = TRUSS.outerPower;
  const length = POWER_SPACER_LENGTH + OVERLAP;
  const half = 1.15;
  squareBeam(b.metal, LOOKS.aluminium, half, [sign * from, sign * (from + length)], 0.07);
  plating(b, faces(sign, from, half, half), random, length, half);
}
