import { PlaneGeometry } from 'three';
import { PLATFORM } from '../../../model/layout';
import { rgb, rod, slab, tint } from './geometry';
import type { Rgb, Xyz } from './geometry';
import type { ShaftMaterials } from './finishes';
import { FLOOR, HALF, LENGTH, TOP, WALL } from './pieces';
import type { Pieces, Zone } from './pieces';

const SITE = 60;
const PAVE = TOP + 0.05;
const ORANGE = rgb('#e07b2a');
const TURF = rgb('#4f8a3e');
const GREY = rgb('#9a9890');
const STEEL = rgb('#8e959b');
const KERB = 0.4;
const MAT = 2.4;

export function sitePieces(pieces: Pieces, { paint }: ShaftMaterials): void {
  const block = (zone: Zone, min: Xyz, max: Xyz, colour: Rgb) =>
    pieces.add(zone, paint, slab(min, max, colour));
  const bar = (zone: Zone, from: Xyz, to: Xyz, radius: number, colour = STEEL, sides?: number) =>
    pieces.add(zone, paint, rod(from, to, radius, colour, sides));
  const fence = (zone: Zone, from: Xyz, to: Xyz, height = 1.2) => {
    const posts = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 2));
    for (let i = 0; i <= posts; i++) {
      const [x, z] = [0, 2].map((k) => from[k] + ((to[k] - from[k]) * i) / posts);
      bar(zone, [x, from[1], z], [x, from[1] + height, z], 0.035, ORANGE);
    }
    [1, 0.55].forEach((h) =>
      bar(
        zone,
        [from[0], from[1] + height * h, from[2]],
        [to[0], to[1] + height * h, to[2]],
        0.028,
        ORANGE,
      ),
    );
    const [x0, x1] = [from[0], to[0]].sort((a, b) => a - b);
    const [z0, z1] = [from[2], to[2]].sort((a, b) => a - b);
    block(
      zone,
      [x0 - 0.02, from[1] + 0.05, z0 - 0.02],
      [x1 + 0.02, from[1] + 0.2, z1 + 0.02],
      ORANGE,
    );
  };
  const edge = (
    zone: Zone,
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    line: [Xyz, Xyz],
    mat: [number, number, number, number],
  ) => {
    block(zone, [x0, TOP, z0], [x1, TOP + 0.3, z1], GREY);
    fence(zone, ...line);
    block(zone, [mat[0], TOP, mat[2]], [mat[1], PAVE + 0.04, mat[3]], TURF);
  };
  const y = TOP + 0.3;
  [-1, 1].forEach((side) => {
    const [a, b] = [side * HALF, side * (HALF + KERB)].sort((p, q) => p - q);
    const [m0, m1] = [side * (HALF + KERB), side * (HALF + KERB + MAT)].sort((p, q) => p - q);
    const x = side * (HALF + 0.2);
    edge(
      'site',
      a,
      b,
      -WALL,
      LENGTH + WALL,
      [
        [x, y, -WALL],
        [x, y, LENGTH + WALL],
      ],
      [m0, m1, -WALL - MAT, LENGTH + WALL + MAT],
    );
    const [x0, x1] = [0, side * HALF].sort((p, q) => p - q);
    edge(
      'site',
      x0,
      x1,
      -KERB,
      0,
      [
        [x0, y, -0.2],
        [x1, y, -0.2],
      ],
      [x0, x1, -KERB - MAT, -KERB],
    );
    edge(
      'far',
      x0,
      x1,
      LENGTH,
      LENGTH + KERB,
      [
        [x0, y, LENGTH + 0.2],
        [x1, y, LENGTH + 0.2],
      ],
      [x0, x1, LENGTH + KERB, LENGTH + KERB + MAT],
    );
  });
  const [near, far, wall] = [LENGTH / 2 - SITE, LENGTH / 2 + SITE, HALF + WALL];
  [
    ['site', -SITE, near, -wall, far],
    ['site', wall, near, SITE, far],
    ['site', -wall, near, 0, -WALL],
    ['site', 0, near, wall, -WALL],
    ['far', -wall, LENGTH + WALL, 0, far],
    ['far', 0, LENGTH + WALL, wall, far],
  ].forEach(([zone, x0, z0, x1, z1]) => {
    const [w, d] = [+x1 - +x0, +z1 - +z0];
    const top = new PlaneGeometry(w, d)
      .rotateX(-Math.PI / 2)
      .translate(+x0 + w / 2, PAVE, +z0 + d / 2);
    pieces.add(zone as Zone, paint, tint(top, rgb('#8d8b85')));
  });
  const [hx, hz] = [-31, 1];
  block('site', [hx, PAVE, hz], [hx + 6, PAVE + 2.7, hz + 3], rgb('#e6e4de'));
  block('site', [hx - 0.2, PAVE + 2.7, hz - 0.2], [hx + 6.2, PAVE + 2.9, hz + 3.2], rgb('#3f6f9e'));
  [0.6, 2.4, 4.2].forEach((dx) =>
    block(
      'site',
      [hx + dx, PAVE + 1.1, hz + 2.99],
      [hx + dx + 1.2, PAVE + 2.1, hz + 3.03],
      rgb('#2c3a46'),
    ),
  );
  block('site', [hx + 6, PAVE, hz + 1], [hx + 6.04, PAVE + 2.1, hz + 2], rgb('#5a6670'));
  const [z0, z1] = PLATFORM.fromPortal;
  const [px, top] = [PLATFORM.minX, PLATFORM.floorY];
  block('site', [px, top - 0.35, z0], [HALF, top, z1], GREY);
  block('site', [px, top, z0], [HALF, top + 0.05, z1], TURF);
  [z0 + 0.6, z1 - 0.6].forEach((z) =>
    block('site', [px + 0.2, FLOOR, z - 0.2], [px + 0.6, top - 0.35, z + 0.2], GREY),
  );
  fence(
    'site',
    [px + 0.1, top + 0.05, z0 + 0.1],
    [px + 0.1, top + 0.05, z1 - 0.1],
    PLATFORM.fenceHeight,
  );
  fence(
    'site',
    [px + 0.1, top + 0.05, z1 - 0.1],
    [HALF, top + 0.05, z1 - 0.1],
    PLATFORM.fenceHeight,
  );
  const [sx0, sx1, sz0, sz1] = [-HALF + 0.3, -HALF + 2.6, LENGTH - 3.2, LENGTH - 0.3];
  const corners: [number, number][] = [
    [sx0, sz0],
    [sx1, sz0],
    [sx1, sz1],
    [sx0, sz1],
  ];
  corners.forEach(([x, z]) => bar('site', [x, FLOOR, z], [x, TOP + 1, z], 0.04));
  for (let level = FLOOR + 2; level <= TOP + 1; level += 2) {
    corners.forEach(([x, z], i) => {
      const [nx, nz] = corners[(i + 1) % 4];
      bar('site', [x, level, z], [nx, level, nz], 0.03);
    });
    const [za, zb] = (level - FLOOR) % 4 < 1 ? [sz0 + 0.3, sz1 - 0.3] : [sz1 - 0.3, sz0 + 0.3];
    bar('site', [sx0 + 1.15, level - 2, za], [sx0 + 1.15, level, zb], 0.32, rgb('#5d6267'), 4);
    bar('site', [sx1, level - 2, sz0], [sx1, level, sz1], 0.025);
  }
}
