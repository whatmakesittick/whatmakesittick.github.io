import { Group, PlaneGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { box } from '@core/scene/geometry/box';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import { COUNTER } from '../../../model/layout';
import { FINISHES } from '../../finishes';
import { StaticParts, partMaterial } from '../context';
import type { PartContext } from '../context';
import { paintedTexture, stonePainter, tilePainter } from './canvasTexture';
import type { Painter } from './canvasTexture';
import { contactShadows, machineSpots } from './contactShadows';
import { addProps, propSpots } from './props';
import { withRoomLight } from './roomLight';
import { FLOOR_Y, ROOM_LOOK, RUN } from './roomLook';
import { withVertexLight } from './vertexLight';

type Box = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];
type Sheen = Pick<MaterialFinish, 'roughness' | 'envMapIntensity'>;

const STONE_PX = [1024, 512] as const;
const TILE_PX = 512;
const TILE_M = 0.3;
const FLOOR_TILE_M = 1.2;
const BAND_M = 0.6;
const PLANE_M = 16;
const PLANE_CELL_M = 1;
const BAND_CELL_M = 0.075;
const TOP_CELL_M = 0.075;
const TILE_PROUD = 0.002;
const BEVEL = 0.004;
const WHITE = '#ffffff';
const KICK = { height: 0.1, depth: 0.06 } as const;
const HANDLE = { width: 0.16, height: 0.01, depth: 0.014, below: 0.035 } as const;
const UNITS = [
  [0.22, 0.78],
  [0.22, 0.34, 0.44],
  [0.22, 0.34, 0.44],
  [0.22, 0.78],
];
const FLOOR_SHEEN = { roughness: 0.8, envMapIntensity: 0.3 } as const;
const TOP = COUNTER.topY - COUNTER.thickness;
const LENGTH = COUNTER.x[1] - COUNTER.x[0];
const { wallZ } = COUNTER;

function slab([x0, x1, y0, y1, z0, z1]: Box): BufferGeometry {
  return box({ minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1 });
}

function cabinetRun(): Record<'fronts' | 'body' | 'handles', Box[]> {
  const { half, front, panel, gap } = RUN;
  const [inner, base, door] = [half - panel, FLOOR_Y + KICK.height, front - panel];
  const fronts: Box[] = [
    [-half, -inner, FLOOR_Y, TOP, wallZ, front],
    [inner, half, FLOOR_Y, TOP, wallZ, front],
  ];
  const body: Box[] = [
    [-inner, inner, base, TOP, wallZ, door],
    [-inner, inner, FLOOR_Y, base, wallZ, front - KICK.depth],
  ];
  const handles: Box[] = [];
  const width = (2 * inner) / UNITS.length;
  UNITS.forEach((shares, unit) => {
    const [left, centre] = [unit * width - inner, (unit + 0.5) * width - inner];
    let top = TOP;
    shares.forEach((share) => {
      const bottom = top - share * (TOP - base);
      fronts.push([left + gap, left + width - gap, bottom + gap, top - gap, door, front]);
      const y = top - HANDLE.below;
      const grip = [centre - HANDLE.width / 2, centre + HANDLE.width / 2] as const;
      handles.push([...grip, y - HANDLE.height, y, front, front + HANDLE.depth]);
      top = bottom;
    });
  });
  return { fronts, body, handles };
}

function cells(lengthM: number, cellM: number): number {
  return Math.ceil(lengthM / cellM);
}

function worktop(): BufferGeometry[] {
  const [[x0, x1], [z0, z1], top] = [COUNTER.x, COUNTER.z, COUNTER.topY];
  const [edge, slope] = [top - BEVEL / 2, BEVEL * Math.SQRT2];
  return [
    slab([x0, x1, TOP, top - BEVEL, z0, z1]),
    new PlaneGeometry(
      x1 - x0 - 2 * BEVEL,
      z1 - z0 - BEVEL,
      cells(x1 - x0, TOP_CELL_M),
      cells(z1 - z0, TOP_CELL_M),
    )
      .rotateX(-Math.PI / 2)
      .translate((x0 + x1) / 2, top, (z0 + z1 - BEVEL) / 2),
    new PlaneGeometry(x1 - x0, slope).rotateX(-Math.PI / 4).translate(0, edge, z1 - BEVEL / 2),
    ...[x0, x1].map((x) =>
      new PlaneGeometry(slope, z1 - z0)
        .rotateX(-Math.PI / 2)
        .rotateZ((Math.sign(x) * -Math.PI) / 4)
        .translate(x - (Math.sign(x) * BEVEL) / 2, edge, (z0 + z1) / 2),
    ),
  ];
}

function textured(
  context: PartContext,
  paint: Painter,
  size: number | readonly [number, number],
  repeat: readonly [number, number],
  sheen: Sheen,
): MaterialFinish {
  const map = context.tracker.track(paintedTexture(size, paint, repeat));
  return { color: WHITE, metalness: 0, ...sheen, map };
}

function addLit(
  context: PartContext,
  parts: StaticParts,
  [finish, geometry]: readonly [MaterialFinish, BufferGeometry],
) {
  const material = partMaterial(context, UNDIMMED_GROUP, finish, 'plain');
  withVertexLight(withRoomLight(material));
  parts.add(UNDIMMED_GROUP, finish, geometry, 'plain');
}

function furniture(context: PartContext, parts: StaticParts): void {
  const tiles = [LENGTH / TILE_M, BAND_M / TILE_M] as const;
  const floorRepeat = PLANE_M / FLOOR_TILE_M;
  const run = cabinetRun();
  const stone = textured(
    context,
    stonePainter(ROOM_LOOK.stone),
    STONE_PX,
    [1, 1],
    ROOM_LOOK.counter,
  );
  const cabinet = { color: ROOM_LOOK.cabinet, roughness: 0.6, metalness: 0, envMapIntensity: 0.5 };
  const surfaces = [
    ...worktop().map((part) => [stone, part] as const),
    [
      textured(context, tilePainter(ROOM_LOOK.tile), TILE_PX, tiles, ROOM_LOOK.tiles),
      new PlaneGeometry(
        LENGTH,
        BAND_M,
        cells(LENGTH, BAND_CELL_M),
        cells(BAND_M, BAND_CELL_M),
      ).translate(0, BAND_M / 2, wallZ + TILE_PROUD),
    ],
    [
      textured(
        context,
        tilePainter(ROOM_LOOK.floor),
        TILE_PX,
        [floorRepeat, floorRepeat],
        FLOOR_SHEEN,
      ),
      new PlaneGeometry(
        PLANE_M,
        PLANE_M,
        cells(PLANE_M, PLANE_CELL_M),
        cells(PLANE_M, PLANE_CELL_M),
      )
        .rotateX(-Math.PI / 2)
        .translate(0, FLOOR_Y, wallZ + PLANE_M / 2),
    ],
    [
      FINISHES.wall,
      new PlaneGeometry(
        PLANE_M,
        PLANE_M / 2,
        cells(PLANE_M, PLANE_CELL_M),
        cells(PLANE_M / 2, PLANE_CELL_M),
      ).translate(0, FLOOR_Y + PLANE_M / 4, wallZ),
    ],
    ...run.fronts.map((front) => [cabinet, slab(front)] as const),
  ] as const;
  surfaces.forEach((surface) => addLit(context, parts, surface));
  const shadowGap = { color: ROOM_LOOK.seam, roughness: 0.8, metalness: 0 };
  run.body.forEach((part) => parts.add(UNDIMMED_GROUP, shadowGap, slab(part), 'plain'));
  run.handles.forEach((part) => parts.add(UNDIMMED_GROUP, 'steel', slab(part), 'plain'));
}

export function buildRoom(context: PartContext): Group {
  const root = new Group();
  root.name = 'room';
  const parts = new StaticParts(context);
  furniture(context, parts);
  addProps(parts);
  parts.flush(root);
  root.add(...contactShadows(context, [...machineSpots(), ...propSpots()]));
  return root;
}
