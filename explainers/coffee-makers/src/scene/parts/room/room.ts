import { Group, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { Texture } from 'three';
import { box } from '@core/scene/geometry/box';
import type { BoxBounds } from '@core/scene/geometry/box';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { MACHINE_IDS } from '../../../ids';
import { COUNTER, worldFootprint } from '../../../model/layout';
import { FINISHES } from '../../finishes';
import type { FinishName } from '../../finishes';
import { StaticParts, registered, trackedMesh } from '../context';
import type { PartContext } from '../context';
import { paintStone, paintTiles, paintedTexture } from './canvasTexture';

const TEXTURE_SIZE = 256;
const STONE_REPEAT = [3, 1.2] as const;
const TILE_REPEAT_M = 0.24;
const WALL_DEPTH = 0.04;
const BACKSPLASH_PROUD = 0.006;
const CABINET = { depth: 0.02, topGap: 0.002, doors: 4, seam: 0.003, seamDepth: 0.002 } as const;
const HANDLE = { width: 0.12, height: 0.012, depth: 0.014, below: 0.06 } as const;
const SHADOW = { spread: 1.35, lift: 0.0008, opacity: 0.6 } as const;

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

function cabinetParts(parts: StaticParts): void {
  const top = COUNTER.topY - COUNTER.thickness - CABINET.topGap;
  const front = COUNTER.cabinetZ;
  parts.add(
    UNDIMMED_GROUP,
    'cabinet',
    slab({
      minX: COUNTER.x[0],
      maxX: COUNTER.x[1],
      minY: COUNTER.cabinetBottomY,
      maxY: top,
      minZ: front - CABINET.depth,
      maxZ: front,
    }),
    'plain',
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

function texturedFinish(name: FinishName, map: Texture) {
  return { ...FINISHES[name], map };
}

function shadowDecals(context: PartContext, root: Group): void {
  const material = registered(
    context,
    UNDIMMED_GROUP,
    new MeshBasicMaterial({
      color: 0x000000,
      map: context.textures.shadow,
      transparent: true,
      opacity: SHADOW.opacity,
      depthWrite: false,
    }),
  );
  MACHINE_IDS.forEach((machine) => {
    const { x, z } = worldFootprint(machine);
    const geometry = new PlaneGeometry(
      (x[1] - x[0]) * SHADOW.spread,
      (z[1] - z[0]) * SHADOW.spread,
    ).rotateX(-Math.PI / 2);
    const decal = trackedMesh(context, geometry, material);
    decal.position.set((x[0] + x[1]) / 2, COUNTER.topY + SHADOW.lift, (z[0] + z[1]) / 2);
    decal.renderOrder = -1;
    root.add(decal);
  });
}

export function buildRoom(context: PartContext): Group {
  const root = new Group();
  root.name = 'room';
  const stone = context.tracker.track(paintedTexture(TEXTURE_SIZE, paintStone, STONE_REPEAT));
  const tileLength = (COUNTER.x[1] - COUNTER.x[0]) / TILE_REPEAT_M;
  const tiles = context.tracker.track(paintedTexture(TEXTURE_SIZE, paintTiles, [tileLength, 1]));
  const parts = new StaticParts(context);
  parts.add(UNDIMMED_GROUP, texturedFinish('counter', stone), slab(counterBounds()), 'plain');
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
  parts.add(
    UNDIMMED_GROUP,
    texturedFinish('backsplash', tiles),
    slab({
      minX: COUNTER.x[0],
      maxX: COUNTER.x[1],
      minY: COUNTER.topY,
      maxY: COUNTER.topY + COUNTER.backsplashHeight,
      minZ: COUNTER.wallZ,
      maxZ: COUNTER.wallZ + BACKSPLASH_PROUD,
    }),
    'plain',
  );
  cabinetParts(parts);
  parts.flush(root);
  shadowDecals(context, root);
  return root;
}
