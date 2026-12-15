import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ResourceTracker } from '@core/scene/resources';
import { PALETTE } from './look';
import { seeded } from './noise';
import { treeSpots } from './scatter';
import type { TreeKind, TreeSpot } from './scatter';

export interface Placement {
  position: Vector3;
  scale: Vector3;
  turn: number;
  colour: Color;
}

const CONIFER = { sides: 7, tiers: 4, base: 0.1, inset: 0.55, droop: 0.05, shrink: 0.78 } as const;
const BROADLEAF = { centre: 0.6, radius: [0.5, 0.38, 0.5], lump: 0.14, seed: 23 } as const;
const TRUNK = { top: 0.025, bottom: 0.045, sides: 5 } as const;
const TRUNK_HEIGHT: Readonly<Record<TreeKind, number>> = { conifer: 0.2, broadleaf: 0.42 };
const CROWN_WHITE = new Color(1, 1, 1);
const TRUNK_TINT = new Color(PALETTE.trunk).multiplyScalar(1.6);
const LIGHTNESS = [0.82, 1.12] as const;
const TINTS: Readonly<Record<TreeKind, readonly string[]>> = {
  conifer: ['#2c4636', '#34503b', '#3b5a40', '#2a3f33', '#41573c'],
  broadleaf: ['#4b6a3c', '#56743f', '#5f7a43', '#476139', '#6b7d45', '#7d7a46'],
};
const UP = new Vector3(0, 1, 0);

function painted(geometry: BufferGeometry, colour: Color): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) colour.toArray(colours, index * 3);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return geometry;
}

function trunk(kind: TreeKind): BufferGeometry {
  const height = TRUNK_HEIGHT[kind];
  const geometry = new CylinderGeometry(TRUNK.top, TRUNK.bottom, height, TRUNK.sides, 1, true);
  geometry.translate(0, height / 2, 0);
  geometry.deleteAttribute('uv');
  return painted(geometry, TRUNK_TINT);
}

function coniferCrown(): BufferGeometry {
  const { tiers, base, inset, droop, shrink, sides } = CONIFER;
  const points = [new Vector2(0, base)];
  const span = (1 - base) / tiers;
  for (let tier = 0; tier < tiers; tier += 1) {
    const reach = 0.5 * shrink ** tier;
    const bottom = base + span * tier;
    points.push(new Vector2(reach, bottom + droop), new Vector2(reach * inset, bottom + span));
  }
  points.push(new Vector2(0, 1));
  const geometry = new LatheGeometry(points, sides);
  geometry.deleteAttribute('uv');
  geometry.computeVertexNormals();
  return painted(geometry, CROWN_WHITE);
}

function broadleafCrown(): BufferGeometry {
  const { centre, radius, lump, seed } = BROADLEAF;
  const random = seeded(seed);
  const shell = new IcosahedronGeometry(1, 1);
  shell.deleteAttribute('uv');
  shell.deleteAttribute('normal');
  const geometry = mergeVertices(shell);
  shell.dispose();
  const position = geometry.getAttribute('position');
  const point = new Vector3();
  const normals = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index);
    point.toArray(normals, index * 3);
    point.multiplyScalar(1 + (random() * 2 - 1) * lump);
    position.setXYZ(index, point.x * radius[0], point.y * radius[1] + centre, point.z * radius[2]);
  }
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  return painted(geometry.toNonIndexed(), CROWN_WHITE);
}

function treeGeometry(kind: TreeKind): BufferGeometry {
  const crown = kind === 'conifer' ? coniferCrown() : broadleafCrown();
  const parts = [crown.index ? crown.toNonIndexed() : crown, trunk(kind).toNonIndexed()];
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

export function instanced(
  geometry: BufferGeometry,
  material: Material,
  placements: readonly Placement[],
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, placements.length);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  placements.forEach(({ position, scale, turn: angle, colour }, index) => {
    mesh.setMatrixAt(index, matrix.compose(position, turn.setFromAxisAngle(UP, angle), scale));
    mesh.setColorAt(index, colour);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

function treePlacement(spot: TreeSpot): Placement {
  const tints = TINTS[spot.kind];
  const pick = tints[Math.floor(spot.shade * tints.length) % tints.length];
  const lightness = LIGHTNESS[0] + (LIGHTNESS[1] - LIGHTNESS[0]) * ((spot.shade * 7.31) % 1);
  return {
    position: new Vector3(spot.x, spot.y, spot.z),
    scale: new Vector3(spot.width, spot.height, spot.width),
    turn: spot.turn,
    colour: new Color(pick).multiplyScalar(lightness),
  };
}

export function buildTrees(material: Material, tracker: ResourceTracker): InstancedMesh[] {
  const spots = treeSpots();
  return (['conifer', 'broadleaf'] as const).map((kind) => {
    const mesh = instanced(
      tracker.track(treeGeometry(kind)),
      material,
      spots.filter((spot) => spot.kind === kind).map(treePlacement),
    );
    mesh.name = `trees-${kind}`;
    return tracker.track(mesh);
  });
}
