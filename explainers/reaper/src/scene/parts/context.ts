import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PartGroup } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';
import type { AirframeLooks } from '../finishes';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
  looks: AirframeLooks;
}

function sharedAttributes(parts: readonly BufferGeometry[]): string[] {
  const [first, ...rest] = parts;
  return Object.keys(first.attributes).filter((name) =>
    rest.every((part) => part.getAttribute(name) !== undefined),
  );
}

export function mergeParts(parts: readonly BufferGeometry[]): BufferGeometry {
  if (parts.length === 1) return parts[0];
  const indexed = parts.every((part) => part.index !== null);
  const prepared = parts.map((part) => (indexed || !part.index ? part : part.toNonIndexed()));
  const names = sharedAttributes(prepared);
  prepared.forEach((part) =>
    Object.keys(part.attributes)
      .filter((name) => !names.includes(name))
      .forEach((name) => part.deleteAttribute(name)),
  );
  const merged = mergeGeometries(prepared);
  new Set([...parts, ...prepared]).forEach((part) => part.dispose());
  if (!merged) throw new Error('Could not merge the part geometries');
  return merged;
}
