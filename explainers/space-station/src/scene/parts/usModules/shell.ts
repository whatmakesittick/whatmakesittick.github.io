import { LOOKS } from '../../finishes';
import type { Look } from '../../geometry/bin';
import { onDrum, platedDrum } from '../../geometry/plates';
import { lid, ring } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { TONES } from '../moduleLooks';

export const PLAIN_CELLS = [8, 10, 14] as const;
export const MIXED_CELLS = [8, 10, 14, 0, 6, 1, 12, 3, 8, 10] as const;
export const NECK_RADIUS = 1.16;
export const NECK = 0.2;
const END_INSET = 0.02;

interface Shell {
  readonly look: Look;
  readonly radius: number;
  readonly length: number;
  readonly around: number;
  readonly along: number;
  readonly cells: readonly number[];
  readonly tilt?: number;
  readonly spread?: number;
  readonly cone?: number;
  readonly coneRadius?: number;
  readonly endLook?: Look;
}

export function shell(kit: Kit, spec: Shell): void {
  const { look, radius, length, along, cells, tilt = 0.02, spread = 0.09, cone = 0.42 } = spec;
  const { plate, metal } = kit.bins;
  const around = kit.rich ? spec.around : Math.ceil(spec.around / 2);
  const segments = kit.rich ? 2 : 1;
  const coneRadius = spec.coneRadius ?? radius * 0.62;
  const from = NECK + cone;
  const to = length - NECK - cone;
  platedDrum(
    plate,
    look,
    kit.random,
    { from, to, radius },
    { around, along, segments, tilt, spread, cells },
  );
  const ends = {
    around: Math.ceil(around / 2),
    along: 1,
    segments: segments * 2,
    tilt: tilt / 2,
    spread,
    cells: PLAIN_CELLS,
  };
  platedDrum(
    plate,
    look,
    kit.random,
    { from: NECK, to: from, radius: coneRadius, endRadius: radius },
    ends,
  );
  platedDrum(
    plate,
    spec.endLook ?? look,
    kit.random,
    { from: to, to: length - NECK, radius, endRadius: coneRadius },
    ends,
  );
  const sides = kit.rich ? 28 : 14;
  for (const [near, far] of [
    [0, NECK],
    [length, length - NECK],
  ]) {
    const low = Math.min(near, far);
    ring(metal, TONES.recess, { from: low, to: low + NECK, radius: NECK_RADIUS * 0.9 }, sides);
    lid(metal, TONES.seam, coneRadius, near < far ? far + END_INSET : far - END_INSET, sides);
    ring(
      metal,
      TONES.ringGrey,
      { from: low + NECK * 0.3, to: low + NECK * 0.7, radius: NECK_RADIUS },
      sides,
      true,
    );
  }
  for (const edge of [from, to])
    ring(
      metal,
      LOOKS.aluminium,
      { from: edge - 0.04, to: edge + 0.04, radius: radius + 0.025 },
      sides * 2,
    );
}

const HOOP_SINK = 0.02;

export function hoop(
  kit: Kit,
  look: Look,
  radius: number,
  along: number,
  width: number,
  lift: number,
): void {
  const [low, high] = [along - width / 2, along + width / 2];
  kit.bins.metal.revolve(
    look,
    [0, 0, 0],
    [0, 1, 0],
    [
      [low, radius - HOOP_SINK],
      [low, radius + lift],
      [high, radius + lift],
      [high, radius - HOOP_SINK],
    ],
    kit.rich ? 56 : 20,
  );
}

export function stringer(
  kit: Kit,
  look: Look,
  radius: number,
  angle: number,
  from: number,
  to: number,
  width: number,
  height = 0.05,
): void {
  kit.bins.metal.box(look, onDrum(radius, angle, (from + to) / 2), [height, to - from, width], {
    turn: [0, -angle, 0],
  });
}
