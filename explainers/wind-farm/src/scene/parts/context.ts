import { InstancedMesh } from 'three';
import type { BufferGeometry, Object3D, Mesh } from 'three';
import type { PartGroup } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AssemblyState, PartId, Point } from '../../ids';
import { FINISHES, PART_FINISHES } from '../finishes';
import type { Finish } from '../finishes';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  readonly textures: SceneTextures;
  readonly labels: Map<PartId, Object3D>;
  readonly anchors: Partial<Record<AnchorId, Object3D>>;
}

export interface Motion {
  readonly delta: number;
  readonly azimuth: number;
  readonly pitchDeg: number;
  readonly rpm: number;
  readonly cameraDistance: number;
}

export interface Section {
  readonly root: Object3D;
  setState(state: AssemblyState): void;
  animate?(motion: Motion, state: AssemblyState): boolean;
}

const DEGREES_TO_RADIANS = Math.PI / 180;
const FACING_WEST_DEG = 270;

export function degrees(value: number): number {
  return value * DEGREES_TO_RADIANS;
}

export function bearingTurn(bearingDeg: number): number {
  return (FACING_WEST_DEG - bearingDeg) * DEGREES_TO_RADIANS;
}

export function label(context: PartContext, part: PartId, parent: Object3D, point: Point): void {
  context.labels.set(part, anchorAt(parent, ...point));
}

export function sceneAnchor(
  context: PartContext,
  id: AnchorId,
  parent: Object3D,
  point: Point,
): Object3D {
  const anchor = anchorAt(parent, ...point);
  context.anchors[id] = anchor;
  return anchor;
}

export function partMesh(
  context: PartContext,
  geometry: BufferGeometry,
  part: PartId,
  finish: Finish = PART_FINISHES[part],
): Mesh {
  const mesh = finishMesh(context, geometry, part, FINISHES[finish]);
  mesh.name = part;
  return mesh;
}

export function groupMesh(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: Finish,
): Mesh {
  return finishMesh(context, geometry, group, FINISHES[finish]);
}

export function instancedMesh(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: Finish,
  count: number,
): InstancedMesh {
  const material = context.materials.get(group, FINISHES[finish]);
  return context.tracker.track(new InstancedMesh(context.tracker.track(geometry), material, count));
}
