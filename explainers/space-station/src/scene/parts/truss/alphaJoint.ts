import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import { ALPHA_JOINT, TRUSS } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { clutter, lattice, sidesOfSquare } from '../fittings';
import type { Bins } from './bins';
import { HALF_HEIGHT, HALF_WIDTH } from './hexFrame';
import { covers, equipment, faces, frameRing } from './panels';

export function alphaFrame(b: Bins, sign: number, random: Random, software: boolean): void {
  const { from, to } = TRUSS.alphaFrame;
  const z = (a: number): number => sign * a;
  const half = 2.1;
  const end = to - 0.1;
  sidesOfSquare(half, HALF_HEIGHT).forEach(([[x, y], [nx, ny]]) => {
    const near = (cx: number, cy: number): ScenePoint => [
      Math.sign(cx) * HALF_WIDTH * 1.4,
      cy,
      z(from),
    ];
    const far = (cx: number, cy: number): ScenePoint => [cx, cy, z(end)];
    lattice(
      b.metal,
      LOOKS.aluminium,
      [near(x, y), far(x, y), far(nx, ny), near(nx, ny)],
      3,
      0.075,
      true,
    );
    b.metal.strut(
      LOOKS.machined,
      far(x, y),
      [Math.sign(x) * 1.1, Math.sign(y) * 1.1, z(end + 0.2)],
      0.09,
    );
  });
  frameRing(b.metal, z(from), HALF_WIDTH * 1.4, HALF_HEIGHT, 0.18);
  frameRing(b.metal, z(end), half, HALF_HEIGHT, 0.2);
  b.metal.box(LOOKS.darkMetal, [0, 0, z((from + to) / 2)], [1.6, 2.2, to - from - 0.6], {
    shade: 0.5,
  });
  const face = faces(sign, from, half * 0.86, HALF_HEIGHT);
  covers(b.cloth, face.front, random, 2, 2.2, 3, 0.55);
  covers(b.cloth, face.back, random, 2, 2.2, 3, 0.55);
  equipment(b, face.top, random, to - from - 0.5, 2.6, 3);
  equipment(b, face.bottom, random, to - from - 0.5, 2.6, 3);
  if (software) return;
  for (const side of [face.front, face.back, face.top, face.bottom])
    clutter(b.fine, random, side, to - from - 0.4, 3.4, 26);
}

const RING_SIDES = 40;

export function alphaRing(b: Bins, sign: number): void {
  const radius = ALPHA_JOINT.diameter / 2;
  const half = ALPHA_JOINT.thickness / 2;
  const at = (dz: number): ScenePoint => [0, 0, sign * (ALPHA_JOINT.y + dz)];
  b.metal.revolve(
    LOOKS.machined,
    at(0),
    at(1),
    [
      [-half, 0.4],
      [-half, radius * 0.96],
      [-half + 0.1, radius],
      [-0.1, radius],
      [-0.08, radius * 0.9],
    ],
    RING_SIDES,
  );
  b.metal.revolve(
    LOOKS.aluminium,
    at(0),
    at(1),
    [
      [0.08, radius * 0.9],
      [0.1, radius],
      [half - 0.1, radius],
      [half, radius * 0.94],
      [half, 0.4],
    ],
    RING_SIDES,
  );
  b.metal.revolve(
    LOOKS.darkMetal,
    at(0),
    at(1),
    [
      [-0.1, radius * 0.88],
      [0.1, radius * 0.88],
    ],
    RING_SIDES,
  );
  const covered = 18;
  for (let i = 0; i < covered; i += 1) {
    const angle = (i / covered) * Math.PI * 2;
    b.cloth.box(
      LOOKS.ivory,
      [
        Math.cos(angle) * (radius + 0.08),
        Math.sin(angle) * (radius + 0.08),
        sign * (ALPHA_JOINT.y - 0.28),
      ],
      [0.12, 0.49, 0.4],
      { turn: [0, 0, angle], soft: 0.04, shade: i % 4 === 0 ? 0.8 : 1, uv: [0.4, 0.4] },
    );
  }
}
