import { PlaneGeometry } from 'three';
import type { BufferGeometry, Material } from 'three';
import { PLATFORM } from '../../../model/layout';
import { rgb, rod, slab, tint } from './geometry';
import type { Xyz } from './geometry';
import type { ShaftMaterials } from './finishes';
import { FLOOR, HALF, LENGTH, TOP, WALL } from './pieces';
import type { Pieces, Zone } from './pieces';

const SITE_HALF = 60;
const SITE_MID_Z = LENGTH / 2;
const PAVE = TOP + 0.05;
const ORANGE = rgb('#e07b2a');
const TURF = rgb('#4f8a3e');
const GREY = rgb('#9a9890');
const STEEL = rgb('#8e959b');
const PAVING = rgb('#8d8b85');
const FENCE_HEIGHT = 1.2;
const POST_STEP = 2;

type Add = (zone: Zone, material: Material, geometry: BufferGeometry) => void;

function fence(
  add: Add,
  zone: Zone,
  material: Material,
  from: Xyz,
  to: Xyz,
  height = FENCE_HEIGHT,
): void {
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const posts = Math.max(1, Math.round(length / POST_STEP));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const x = from[0] + (to[0] - from[0]) * t;
    const z = from[2] + (to[2] - from[2]) * t;
    add(zone, material, rod([x, from[1], z], [x, from[1] + height, z], 0.035, ORANGE));
  }
  [height, height * 0.55].forEach((h) => {
    add(
      zone,
      material,
      rod([from[0], from[1] + h, from[2]], [to[0], to[1] + h, to[2]], 0.028, ORANGE),
    );
  });
  const thin = 0.02;
  const min: Xyz = [
    Math.min(from[0], to[0]) - thin,
    from[1] + 0.05,
    Math.min(from[2], to[2]) - thin,
  ];
  const max: Xyz = [
    Math.max(from[0], to[0]) + thin,
    from[1] + 0.2,
    Math.max(from[2], to[2]) + thin,
  ];
  add(zone, material, slab(min, max, ORANGE));
}

function edge(
  add: Add,
  materials: ShaftMaterials,
  zone: Zone,
  inner: Xyz,
  outer: Xyz,
  line: [Xyz, Xyz],
): void {
  add(zone, materials.paint, slab(inner, [outer[0], TOP + 0.3, outer[2]], GREY));
  fence(add, zone, materials.paint, line[0], line[1]);
}

function topEdges(add: Add, materials: ShaftMaterials): void {
  const y = TOP + 0.3;
  const k = 0.4;
  const mat = 2.4;
  [-1, 1].forEach((side) => {
    const x0 = side * HALF;
    const x1 = side * (HALF + k);
    edge(
      add,
      materials,
      'site',
      [Math.min(x0, x1), TOP, -WALL],
      [Math.max(x0, x1), 0, LENGTH + WALL],
      [
        [side * (HALF + 0.2), y, -WALL],
        [side * (HALF + 0.2), y, LENGTH + WALL],
      ],
    );
    const m0 = side * (HALF + k);
    const m1 = side * (HALF + k + mat);
    add(
      'site',
      materials.paint,
      slab(
        [Math.min(m0, m1), TOP, -WALL - mat],
        [Math.max(m0, m1), PAVE + 0.04, LENGTH + WALL + mat],
        TURF,
      ),
    );
    const xs = [Math.min(0, side * HALF), Math.max(0, side * HALF)];
    edge(
      add,
      materials,
      'site',
      [xs[0], TOP, -k],
      [xs[1], 0, 0],
      [
        [xs[0], y, -0.2],
        [xs[1], y, -0.2],
      ],
    );
    add('site', materials.paint, slab([xs[0], TOP, -k - mat], [xs[1], PAVE + 0.04, -k], TURF));
    edge(
      add,
      materials,
      'far',
      [xs[0], TOP, LENGTH],
      [xs[1], 0, LENGTH + k],
      [
        [xs[0], y, LENGTH + 0.2],
        [xs[1], y, LENGTH + 0.2],
      ],
    );
    add(
      'far',
      materials.paint,
      slab([xs[0], TOP, LENGTH + k], [xs[1], PAVE + 0.04, LENGTH + k + mat], TURF),
    );
  });
}

function hardStanding(add: Add, materials: ShaftMaterials): void {
  const pave = (zone: Zone, min: [number, number], max: [number, number]): void => {
    const [w, d] = [max[0] - min[0], max[1] - min[1]];
    const top = new PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    add(zone, materials.paint, tint(top.translate(min[0] + w / 2, PAVE, min[1] + d / 2), PAVING));
  };
  const near = SITE_MID_Z - SITE_HALF;
  const far = SITE_MID_Z + SITE_HALF;
  const side = HALF + WALL;
  pave('site', [-SITE_HALF, near], [-side, far]);
  pave('site', [side, near], [SITE_HALF, far]);
  [
    [-side, 0],
    [0, side],
  ].forEach(([x0, x1]) => {
    pave('site', [x0, near], [x1, -WALL]);
    pave('far', [x0, LENGTH + WALL], [x1, far]);
  });
}

function hut(add: Add, materials: ShaftMaterials): void {
  const [x0, z0] = [-31, 1];
  const body = rgb('#e6e4de');
  add('site', materials.paint, slab([x0, PAVE, z0], [x0 + 6, PAVE + 2.7, z0 + 3], body));
  add(
    'site',
    materials.paint,
    slab([x0 - 0.2, PAVE + 2.7, z0 - 0.2], [x0 + 6.2, PAVE + 2.9, z0 + 3.2], rgb('#3f6f9e')),
  );
  [0.6, 2.4, 4.2].forEach((dx) => {
    add(
      'site',
      materials.paint,
      slab(
        [x0 + dx, PAVE + 1.1, z0 + 2.99],
        [x0 + dx + 1.2, PAVE + 2.1, z0 + 3.03],
        rgb('#2c3a46'),
      ),
    );
  });
  add(
    'site',
    materials.paint,
    slab([x0 + 6, PAVE, z0 + 1], [x0 + 6.04, PAVE + 2.1, z0 + 2], rgb('#5a6670')),
  );
}

function platform(add: Add, materials: ShaftMaterials): void {
  const [z0, z1] = PLATFORM.fromPortal;
  const top = PLATFORM.floorY;
  add('site', materials.paint, slab([PLATFORM.minX, top - 0.35, z0], [HALF, top, z1], GREY));
  add('site', materials.paint, slab([PLATFORM.minX, top, z0], [HALF, top + 0.05, z1], TURF));
  [z0 + 0.6, z1 - 0.6].forEach((z) => {
    add(
      'site',
      materials.paint,
      slab([PLATFORM.minX + 0.2, FLOOR, z - 0.2], [PLATFORM.minX + 0.6, top - 0.35, z + 0.2], GREY),
    );
  });
  const x = PLATFORM.minX + 0.1;
  const y = top + 0.05;
  fence(add, 'site', materials.paint, [x, y, z0 + 0.1], [x, y, z1 - 0.1], PLATFORM.fenceHeight);
  fence(add, 'site', materials.paint, [x, y, z1 - 0.1], [HALF, y, z1 - 0.1], PLATFORM.fenceHeight);
}

function stairTower(add: Add, materials: ShaftMaterials): void {
  const [x0, x1, z0, z1] = [-HALF + 0.3, -HALF + 2.6, LENGTH - 3.2, LENGTH - 0.3];
  const corners: [number, number][] = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
  corners.forEach(([x, z]) =>
    add('site', materials.paint, rod([x, FLOOR, z], [x, TOP + 1, z], 0.04, STEEL)),
  );
  for (let y = FLOOR + 2; y <= TOP + 1; y += 2) {
    corners.forEach(([x, z], i) => {
      const [nx, nz] = corners[(i + 1) % 4];
      add('site', materials.paint, rod([x, y, z], [nx, y, nz], 0.03, STEEL));
    });
    const up = (y - FLOOR) % 4 < 1;
    const [za, zb] = up ? [z0 + 0.3, z1 - 0.3] : [z1 - 0.3, z0 + 0.3];
    add(
      'site',
      materials.paint,
      rod([x0 + 1.15, y - 2, za], [x0 + 1.15, y, zb], 0.32, rgb('#5d6267'), 4),
    );
    add('site', materials.paint, rod([x1, y - 2, z0], [x1, y, z1], 0.025, STEEL));
  }
}

export function sitePieces(pieces: Pieces, materials: ShaftMaterials): void {
  const add: Add = (zone, material, geometry) => pieces.add(zone, material, geometry);
  topEdges(add, materials);
  hardStanding(add, materials);
  hut(add, materials);
  platform(add, materials);
  stairTower(add, materials);
}
