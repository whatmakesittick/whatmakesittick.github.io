import { PlaneGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { PLATFORM } from '../../../model/layout';
import { rgb, shade, tint } from './geometry';
import type { Xyz } from './geometry';
import type { ShaftMaterials } from './finishes';
import { FLOOR, HALF, LENGTH, TOP } from './pieces';
import type { Make, Pieces, Zone } from './pieces';

const PILASTER = { width: 1.1, proud: 0.7 } as const;
const BEAM = { height: 0.9, proud: 0.5 } as const;
const CAP = { height: 1.3, proud: 0.9 } as const;
const LEVELS = [-2.6, 3.4, 9.4, 14.6] as const;
const SPREAD = 0.8;
const CLOTH = rgb('#93372e');
const CAP_TOP = TOP - CAP.height;
const W = PILASTER.width / 2;

function decal(axis: 0 | 1 | 2, sign = 1): Make {
  return (min, max) => {
    const size = [0, 1, 2].map((i) => max[i] - min[i]);
    const centre = [0, 1, 2].map((i) => (min[i] + max[i]) / 2) as unknown as Xyz;
    if (axis === 1)
      return new PlaneGeometry(size[0], size[2]).rotateX(-Math.PI / 2).translate(...centre);
    const plane =
      axis === 0 ? new PlaneGeometry(size[2], size[1]) : new PlaneGeometry(size[0], size[1]);
    return plane.rotateY(axis === 0 ? (sign * Math.PI) / 2 : 0).translate(...centre);
  };
}

function cloth(width: number, height: number): BufferGeometry {
  return tint(new PlaneGeometry(width, height, 10, 1), (p) => {
    const fold = 0.5 + 0.5 * Math.sin(((p.x / width) * 3 + 0.25) * Math.PI * 2);
    return shade(CLOTH, (0.8 + 0.2 * fold) * (0.92 + 0.08 * (p.y / height + 0.5)));
  });
}

export function wallStructure(pieces: Pieces, { wall, shadow, paint }: ShaftMaterials): void {
  const box = (zone: Zone, min: Xyz, max: Xyz, make?: Make) =>
    pieces.box(zone, make ? shadow : wall, min, max, make);
  [-1, 1].forEach((side) => {
    const inner = side * HALF;
    const span = (proud: number) => [inner, inner - side * proud].sort((a, b) => a - b);
    const [px0, px1] = span(PILASTER.proud);
    const [sx0, sx1] = span(0.02);
    const flat = decal(0, -side);
    [0.55, 6.2, 11.8, 17.45].forEach((z) => {
      box('shell', [px0, FLOOR, z - W], [px1, CAP_TOP, z + W]);
      box('shell', [sx0, FLOOR, z - W - SPREAD], [sx1, CAP_TOP, z + W + SPREAD], flat);
    });
    const [bx0, bx1] = span(BEAM.proud);
    LEVELS.forEach((y) => {
      box('shell', [bx0, y, 0], [bx1, y + BEAM.height, LENGTH]);
      box('shell', [sx0, y - SPREAD, 0], [sx1, y + SPREAD, LENGTH], flat);
    });
    const [cx0, cx1] = span(CAP.proud);
    box('shell', [cx0, CAP_TOP, 0], [cx1, TOP, LENGTH]);
    box('shell', [sx0, FLOOR - 1, 0], [sx1, FLOOR + 1, LENGTH], flat);
    box('shell', [inner - 1.2, FLOOR + 0.02, 0], [inner + 1.2, FLOOR + 0.02, LENGTH], decal(1));
    pieces.add(
      'shell',
      paint,
      cloth(1.3, 4.4)
        .rotateY((-side * Math.PI) / 2)
        .translate(inner - side * 0.04, 6.6, 9),
    );
    box('portal', [side * 9.65 - W, FLOOR, 0], [side * 9.65 + W, CAP_TOP, PILASTER.proud]);
    box('far', [side * 5.5 - W, FLOOR, LENGTH - PILASTER.proud], [side * 5.5 + W, CAP_TOP, LENGTH]);
  });
  [LEVELS[2], LEVELS[3]].forEach((y) => {
    box('portal', [-HALF, y, 0], [HALF, y + BEAM.height, BEAM.proud]);
    box('portal', [-HALF, y - SPREAD, 0.02], [HALF, y + SPREAD, 0.02], decal(2));
  });
  box('portal', [-HALF, CAP_TOP, 0], [HALF, TOP, CAP.proud]);
  box('portal', [-HALF, FLOOR - 1, 0.02], [HALF, FLOOR + 1, 0.02], decal(2));
  pieces.add('portal', paint, cloth(11, 2).translate(0, 12, 0.04));
  LEVELS.forEach((y) =>
    box('far', [-HALF, y, LENGTH - BEAM.proud], [HALF, y + BEAM.height, LENGTH]),
  );
  box('far', [-HALF, CAP_TOP, LENGTH - CAP.proud], [HALF, TOP, LENGTH]);
  const y = FLOOR + 0.025;
  [
    [-HALF, -1, HALF, 1.6],
    [-10, -0.6, 10, 3.4],
    [PLATFORM.minX - 0.4, 0.6, HALF, 9.4],
    [-2.8, 0.2, 2.8, 15.6],
  ].forEach(([x0, z0, x1, z1]) => box('shell', [x0, y, z0], [x1, y, z1], decal(1)));
}
