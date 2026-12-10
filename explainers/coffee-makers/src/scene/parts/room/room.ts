import { Group } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { box } from '@core/scene/geometry/box';
import type { BoxBounds } from '@core/scene/geometry/box';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import { COUNTER } from '../../../model/layout';
import { StaticParts, partMaterial } from '../context';
import type { PartContext } from '../context';
import { paintTileNormals, paintedTexture, stonePainter, tilePainter } from './canvasTexture';
import { contactShadows, machineSpots } from './contactShadows';
import { withRoomLight } from './roomLight';
import { ROOM_LOOK } from './roomLook';

const STONE_PX = [1024, 512] as const;
const TILE_PX = 512;
const TILE_SPAN_M = 0.3;
const WHITE = '#ffffff';
const WALL_DEPTH = 0.04;
const BACKSPLASH_PROUD = 0.006;
const CABINET = { depth: 0.02, topGap: 0.002, doors: 4, seam: 0.003, seamDepth: 0.002 } as const;
const HANDLE = { width: 0.12, height: 0.012, depth: 0.014, below: 0.06 } as const;

function slab(bounds: BoxBounds) {
  return box(bounds);
}

function counterBounds(): BoxBounds {
  return {
    minX: COUNTER.x[0],
    maxX: COUNTER.x[1],
    minY: COUNTER.topY - COUNTER.thickness,
    maxY: COUNTER.topY,
    minZ: COUNTER.z[0],
    maxZ: COUNTER.z[1],
  };
}

function litPart(
  context: PartContext,
  parts: StaticParts,
  finish: MaterialFinish,
  geometry: BufferGeometry,
): void {
  parts.add(UNDIMMED_GROUP, finish, geometry, 'plain');
  withRoomLight(partMaterial(context, UNDIMMED_GROUP, finish, 'plain'));
}

function cabinetParts(context: PartContext, parts: StaticParts): void {
  const top = COUNTER.topY - COUNTER.thickness - CABINET.topGap;
  const front = COUNTER.cabinetZ;
  litPart(
    context,
    parts,
    { color: ROOM_LOOK.cabinet, roughness: 0.6, metalness: 0, envMapIntensity: 0.5 },
    slab({
      minX: COUNTER.x[0],
      maxX: COUNTER.x[1],
      minY: COUNTER.cabinetBottomY,
      maxY: top,
      minZ: front - CABINET.depth,
      maxZ: front,
    }),
  );
  const width = (COUNTER.x[1] - COUNTER.x[0]) / CABINET.doors;
  for (let door = 1; door < CABINET.doors; door += 1) {
    const x = COUNTER.x[0] + door * width;
    parts.add(
      UNDIMMED_GROUP,
      'plasticDark',
      slab({
        minX: x - CABINET.seam / 2,
        maxX: x + CABINET.seam / 2,
        minY: COUNTER.cabinetBottomY,
        maxY: top,
        minZ: front,
        maxZ: front + CABINET.seamDepth,
      }),
      'plain',
    );
  }
  for (let door = 0; door < CABINET.doors; door += 1) {
    const centre = COUNTER.x[0] + (door + 0.5) * width;
    parts.add(
      UNDIMMED_GROUP,
      'steel',
      slab({
        minX: centre - HANDLE.width / 2,
        maxX: centre + HANDLE.width / 2,
        minY: top - HANDLE.below - HANDLE.height,
        maxY: top - HANDLE.below,
        minZ: front,
        maxZ: front + HANDLE.depth,
      }),
      'plain',
    );
  }
}

function stoneFinish(context: PartContext): MaterialFinish {
  const map = paintedTexture(STONE_PX, stonePainter(ROOM_LOOK.stone), [1, 1]);
  return { color: WHITE, metalness: 0, ...ROOM_LOOK.counter, map: context.tracker.track(map) };
}

function tileFinish(context: PartContext, height: number): MaterialFinish {
  const repeat = [(COUNTER.x[1] - COUNTER.x[0]) / TILE_SPAN_M, height / TILE_SPAN_M] as const;
  const map = paintedTexture(TILE_PX, tilePainter(ROOM_LOOK.tile), repeat);
  const normalMap = paintedTexture(TILE_PX, paintTileNormals, repeat, false);
  return {
    color: WHITE,
    metalness: 0,
    ...ROOM_LOOK.tiles,
    map: context.tracker.track(map),
    normalMap: context.tracker.track(normalMap),
  };
}

function groundShadows(context: PartContext): Mesh {
  const { wide, tight } = machineSpots();
  return contactShadows(context, [
    ...wide.map((spot) => [spot, ROOM_LOOK.wideShadow] as const),
    ...tight.map((spot) => [spot, ROOM_LOOK.tightShadow] as const),
  ]);
}

export function buildRoom(context: PartContext): Group {
  const root = new Group();
  root.name = 'room';
  const parts = new StaticParts(context);
  litPart(context, parts, stoneFinish(context), slab(counterBounds()));
  parts.add(
    UNDIMMED_GROUP,
    'wall',
    slab({
      minX: COUNTER.x[0],
      maxX: COUNTER.x[1],
      minY: COUNTER.topY,
      maxY: COUNTER.wallTopY,
      minZ: COUNTER.wallZ - WALL_DEPTH,
      maxZ: COUNTER.wallZ,
    }),
    'plain',
  );
  litPart(
    context,
    parts,
    tileFinish(context, COUNTER.wallTopY - COUNTER.topY),
    slab({
      minX: COUNTER.x[0],
      maxX: COUNTER.x[1],
      minY: COUNTER.topY,
      maxY: COUNTER.wallTopY,
      minZ: COUNTER.wallZ,
      maxZ: COUNTER.wallZ + BACKSPLASH_PROUD,
    }),
  );
  cabinetParts(context, parts);
  parts.flush(root);
  root.add(groundShadows(context));
  return root;
}
