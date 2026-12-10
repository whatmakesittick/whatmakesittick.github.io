import { Group } from 'three';
import type { BufferGeometry } from 'three';
import { box } from '@core/scene/geometry/box';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import { COUNTER } from '../../../model/layout';
import { StaticParts, partMaterial } from '../context';
import type { PartContext } from '../context';
import { paintedTexture, stonePainter, tilePainter } from './canvasTexture';
import { contactShadows, machineSpots } from './contactShadows';
import { addProps, propSpots } from './props';
import { withRoomLight } from './roomLight';
import { ROOM_LOOK } from './roomLook';

type Span = readonly number[];

const STONE_PX = [1024, 512] as const;
const TILE_PX = 512;
const TILE_SPAN_M = 0.3;
const TILE_PROUD = 0.006;
const WALL_DEPTH = 0.04;
const WHITE = '#ffffff';
const CABINET = { depth: 0.02, topGap: 0.002, doors: 4, seam: 0.003, seamDepth: 0.002 } as const;
const HANDLE = { width: 0.12, height: 0.012, depth: 0.014, below: 0.06 } as const;
const [LEFT, RIGHT] = COUNTER.x;

function slab(x: Span, y: Span, z: Span): BufferGeometry {
  return box({ minX: x[0], maxX: x[1], minY: y[0], maxY: y[1], minZ: z[0], maxZ: z[1] });
}

function around(centre: number, size: number): Span {
  return [centre - size / 2, centre + size / 2];
}

function lit(context: PartContext, finish: MaterialFinish): MaterialFinish {
  withRoomLight(partMaterial(context, UNDIMMED_GROUP, finish, 'plain'));
  return finish;
}

function cabinetParts(context: PartContext, parts: StaticParts): void {
  const top = COUNTER.topY - COUNTER.thickness - CABINET.topGap;
  const front = COUNTER.cabinetZ;
  const height = [COUNTER.cabinetBottomY, top];
  const cabinet = { color: ROOM_LOOK.cabinet, roughness: 0.6, metalness: 0, envMapIntensity: 0.5 };
  const seam = { color: ROOM_LOOK.seam, roughness: 0.8, metalness: 0 };
  const body = slab(COUNTER.x, height, [front - CABINET.depth, front]);
  parts.add(UNDIMMED_GROUP, lit(context, cabinet), body, 'plain');
  const width = (RIGHT - LEFT) / CABINET.doors;
  const handleY = [top - HANDLE.below - HANDLE.height, top - HANDLE.below];
  for (let door = 0; door < CABINET.doors; door += 1) {
    const handle = slab(around(LEFT + (door + 0.5) * width, HANDLE.width), handleY, [
      front,
      front + HANDLE.depth,
    ]);
    parts.add(UNDIMMED_GROUP, 'steel', handle, 'plain');
    if (door === 0) continue;
    const gap = around(LEFT + door * width, CABINET.seam);
    parts.add(UNDIMMED_GROUP, seam, slab(gap, height, [front, front + CABINET.seamDepth]), 'plain');
  }
}

function stoneFinish(context: PartContext): MaterialFinish {
  const map = paintedTexture(STONE_PX, stonePainter(ROOM_LOOK.stone), [1, 1]);
  return { color: WHITE, metalness: 0, ...ROOM_LOOK.counter, map: context.tracker.track(map) };
}

function tileFinish(context: PartContext): MaterialFinish {
  const height = COUNTER.wallTopY - COUNTER.topY;
  const repeat = [(RIGHT - LEFT) / TILE_SPAN_M, height / TILE_SPAN_M] as const;
  const map = paintedTexture(TILE_PX, tilePainter(ROOM_LOOK.tile), repeat);
  return { color: WHITE, metalness: 0, ...ROOM_LOOK.tiles, map: context.tracker.track(map) };
}

export function buildRoom(context: PartContext): Group {
  const root = new Group();
  root.name = 'room';
  const parts = new StaticParts(context);
  const { topY, wallZ, wallTopY } = COUNTER;
  const counter = slab(COUNTER.x, [topY - COUNTER.thickness, topY], COUNTER.z);
  parts.add(UNDIMMED_GROUP, lit(context, stoneFinish(context)), counter, 'plain');
  const wall = slab(COUNTER.x, [topY, wallTopY], [wallZ - WALL_DEPTH, wallZ]);
  parts.add(UNDIMMED_GROUP, 'wall', wall, 'plain');
  const tiles = slab(COUNTER.x, [topY, wallTopY], [wallZ, wallZ + TILE_PROUD]);
  parts.add(UNDIMMED_GROUP, lit(context, tileFinish(context)), tiles, 'plain');
  cabinetParts(context, parts);
  addProps(parts);
  parts.flush(root);
  root.add(...contactShadows(context, [...machineSpots(), ...propSpots()]));
  return root;
}
