import { PlaneGeometry } from 'three';
import type { BufferGeometry, Material } from 'three';
import { PLATFORM } from '../../../model/layout';
import { metreUv, rgb, shade, slab, tint } from './geometry';
import type { Xyz } from './geometry';
import type { ShaftMaterials } from './finishes';
import { CUT_Y, FLOOR, HALF, LENGTH, TOP, WALL_TILE_M, grime } from './pieces';
import type { Pieces, Zone } from './pieces';

const PILASTER = { width: 1.1, proud: 0.7 } as const;
const BEAM = { height: 0.9, proud: 0.5 } as const;
const CAP = { height: 1.3, proud: 0.9 } as const;
const LEVELS = [-2.6, 3.4, 9.4, 14.6] as const;
const SIDE_PILASTERS = [0.55, 6.2, 11.8, 17.45] as const;
const FAR_PILASTERS = [-5.5, 5.5] as const;
const PORTAL_PILASTER_X = 9.65;
const SHADOW_SPREAD = 0.8;
const CLOTH = rgb('#93372e');
const CAP_TOP = TOP - CAP.height;

type Box = readonly [Xyz, Xyz];

function keptParts([min, max]: Box): Box[] {
  const parts: Box[] = [];
  if (min[0] < 0) parts.push([min, [Math.min(max[0], 0), max[1], max[2]]]);
  if (max[0] > 0 && min[1] < CUT_Y) {
    parts.push([
      [Math.max(min[0], 0), min[1], min[2]],
      [max[0], Math.min(max[1], CUT_Y), max[2]],
    ]);
  }
  return parts;
}

function addBox(
  pieces: Pieces,
  zone: Zone,
  material: Material,
  box: Box,
  make: (box: Box) => BufferGeometry,
): void {
  const [min, max] = box;
  const whole = min[0] >= 0 || max[0] <= 0 ? !(min[0] >= 0 && max[1] > CUT_Y) : false;
  if (whole) {
    pieces.add(zone, material, make(box), ['whole', 'section']);
    return;
  }
  pieces.add(zone, material, make(box), ['whole']);
  keptParts(box).forEach((part) => pieces.add(zone, material, make(part), ['section']));
}

const concrete = (box: Box): BufferGeometry =>
  metreUv(
    slab(box[0], box[1], (p) => shade(grime(p.y), 1.04)),
    WALL_TILE_M,
  );

function decal(box: Box, normal: 'x' | 'y' | 'z', sign: number): BufferGeometry {
  const [min, max] = box;
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const centre = [0, 1, 2].map((i) => (min[i] + max[i]) / 2) as [number, number, number];
  if (normal === 'y')
    return new PlaneGeometry(size[0], size[2]).rotateX(-Math.PI / 2).translate(...centre);
  if (normal === 'x') {
    return new PlaneGeometry(size[2], size[1]).rotateY((sign * Math.PI) / 2).translate(...centre);
  }
  return new PlaneGeometry(size[0], size[1]).rotateY(sign > 0 ? 0 : Math.PI).translate(...centre);
}

function cloth(width: number, height: number): BufferGeometry {
  const geometry = new PlaneGeometry(width, height, 10, 1);
  return tint(geometry, (p) => {
    const fold = 0.5 + 0.5 * Math.sin(((p.x / width) * 3 + 0.25) * Math.PI * 2);
    return shade(CLOTH, (0.8 + 0.2 * fold) * (0.92 + 0.08 * (p.y / height + 0.5)));
  });
}

function sideWalls(pieces: Pieces, materials: ShaftMaterials): void {
  [-1, 1].forEach((side) => {
    const inner = side * HALF;
    const span = (proud: number): [number, number] => [
      Math.min(inner, inner - side * proud),
      Math.max(inner, inner - side * proud),
    ];
    const [px0, px1] = span(PILASTER.proud);
    const [bx0, bx1] = span(BEAM.proud);
    const [cx0, cx1] = span(CAP.proud);
    const [sx0, sx1] = span(0.02);
    SIDE_PILASTERS.forEach((z) => {
      const w = PILASTER.width / 2;
      addBox(
        pieces,
        'shell',
        materials.wall,
        [
          [px0, FLOOR, z - w],
          [px1, CAP_TOP, z + w],
        ],
        concrete,
      );
      const shadow: Box = [
        [sx0, FLOOR, z - w - SHADOW_SPREAD],
        [sx1, CAP_TOP, z + w + SHADOW_SPREAD],
      ];
      addBox(pieces, 'shell', materials.shadow, shadow, (b) => decal(b, 'x', -side));
    });
    LEVELS.forEach((y) => {
      addBox(
        pieces,
        'shell',
        materials.wall,
        [
          [bx0, y, 0],
          [bx1, y + BEAM.height, LENGTH],
        ],
        concrete,
      );
      const shadow: Box = [
        [sx0, y - SHADOW_SPREAD, 0],
        [sx1, y + SHADOW_SPREAD, LENGTH],
      ];
      addBox(pieces, 'shell', materials.shadow, shadow, (b) => decal(b, 'x', -side));
    });
    addBox(
      pieces,
      'shell',
      materials.wall,
      [
        [cx0, CAP_TOP, 0],
        [cx1, TOP, LENGTH],
      ],
      concrete,
    );
    const foot: Box = [
      [sx0, FLOOR - 1, 0],
      [sx1, FLOOR + 1, LENGTH],
    ];
    addBox(pieces, 'shell', materials.shadow, foot, (b) => decal(b, 'x', -side));
    const floor: Box = [
      [inner - 1.2, FLOOR + 0.02, 0],
      [inner + 1.2, FLOOR + 0.02, LENGTH],
    ];
    addBox(pieces, 'shell', materials.shadow, floor, (b) => decal(b, 'y', 1));
    const banner = cloth(1.3, 4.4).rotateY((-side * Math.PI) / 2);
    pieces.add('shell', materials.paint, banner.translate(inner - side * 0.04, 6.6, 9));
  });
}

function portalWall(pieces: Pieces, materials: ShaftMaterials): void {
  [-1, 1].forEach((side) => {
    const x = side * PORTAL_PILASTER_X;
    const w = PILASTER.width / 2;
    const box: Box = [
      [x - w, FLOOR, 0],
      [x + w, CAP_TOP, PILASTER.proud],
    ];
    addBox(pieces, 'portal', materials.wall, box, concrete);
  });
  const lintel: Box = [
    [-HALF, LEVELS[2], 0],
    [HALF, LEVELS[2] + BEAM.height, BEAM.proud],
  ];
  addBox(pieces, 'portal', materials.wall, lintel, concrete);
  addBox(
    pieces,
    'portal',
    materials.wall,
    [
      [-HALF, LEVELS[3], 0],
      [HALF, LEVELS[3] + BEAM.height, BEAM.proud],
    ],
    concrete,
  );
  addBox(
    pieces,
    'portal',
    materials.wall,
    [
      [-HALF, CAP_TOP, 0],
      [HALF, TOP, CAP.proud],
    ],
    concrete,
  );
  [LEVELS[2], LEVELS[3]].forEach((y) => {
    const shadow: Box = [
      [-HALF, y - SHADOW_SPREAD, 0.02],
      [HALF, y + SHADOW_SPREAD, 0.02],
    ];
    addBox(pieces, 'portal', materials.shadow, shadow, (b) => decal(b, 'z', 1));
  });
  const foot: Box = [
    [-HALF, FLOOR - 1, 0.02],
    [HALF, FLOOR + 1, 0.02],
  ];
  addBox(pieces, 'portal', materials.shadow, foot, (b) => decal(b, 'z', 1));
  pieces.add('portal', materials.paint, cloth(11, 2).translate(0, 12, 0.04));
}

function farWall(pieces: Pieces, materials: ShaftMaterials): void {
  const face = LENGTH;
  FAR_PILASTERS.forEach((x) => {
    const w = PILASTER.width / 2;
    addBox(
      pieces,
      'far',
      materials.wall,
      [
        [x - w, FLOOR, face - PILASTER.proud],
        [x + w, CAP_TOP, face],
      ],
      concrete,
    );
  });
  LEVELS.forEach((y) => {
    const box: Box = [
      [-HALF, y, face - BEAM.proud],
      [HALF, y + BEAM.height, face],
    ];
    addBox(pieces, 'far', materials.wall, box, concrete);
  });
  addBox(
    pieces,
    'far',
    materials.wall,
    [
      [-HALF, CAP_TOP, face - CAP.proud],
      [HALF, TOP, face],
    ],
    concrete,
  );
}

function floorShadows(pieces: Pieces, materials: ShaftMaterials): void {
  const y = FLOOR + 0.025;
  const boxes: Box[] = [
    [
      [-HALF, y, -1],
      [HALF, y, 1.6],
    ],
    [
      [-10, y, -0.6],
      [10, y, 3.4],
    ],
    [
      [PLATFORM.minX - 0.4, y, 0.6],
      [HALF, y, 9.4],
    ],
    [
      [-2.8, y, 0.2],
      [2.8, y, 15.6],
    ],
  ];
  boxes.forEach((box) => addBox(pieces, 'shell', materials.shadow, box, (b) => decal(b, 'y', 1)));
}

export function wallStructure(pieces: Pieces, materials: ShaftMaterials): void {
  sideWalls(pieces, materials);
  portalWall(pieces, materials);
  farWall(pieces, materials);
  floorShadows(pieces, materials);
}
