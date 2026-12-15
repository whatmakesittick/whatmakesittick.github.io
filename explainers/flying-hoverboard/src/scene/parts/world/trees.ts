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

const CONIFER = { sides: 5, tiers: 3, base: 0.12, inset: 0.5, droop: 0.06, shrink: 0.72 } as const;
const BROADLEAF = { radius: [0.36, 0.3, 0.36], lump: 0.22, seed: 23 } as const;
type Member = readonly [x: number, z: number, size: number];
const STANDS: Readonly<Record<TreeKind, readonly Member[]>> = {
  conifer: [
    [0, 0, 1],
    [0.95, 0.35, 0.72],
    [-0.45, -0.9, 0.58],
  ],
  broadleaf: [
    [0, 0.62, 1],
    [0.3, 0.5, 0.8],
    [-0.28, 0.46, 0.85],
    [0.05, 0.78, 0.7],
  ],
};
const TRUNK = { top: 0.025, bottom: 0.045, sides: 5 } as const;
const TRUNK_HEIGHT: Readonly<Record<TreeKind, number>> = { conifer: 0.2, broadleaf: 0.42 };
const CROWN_WHITE = new Color(1, 1, 1);
const TRUNK_TINT = new Color(PALETTE.trunk).multiplyScalar(1.6);
const LIGHTNESS = [0.82, 1.12] as const;
const LIGHTNESS_SPREAD = 7.31;
const TINTS: Readonly<Record<TreeKind, readonly string[]>> = {
  conifer: ['#1f3328', '#263b2e', '#2c4433', '#22362a', '#30442f'],
  broadleaf: ['#3d5233', '#465a35', '#4f5f38', '#3a4a30', '#58603a', '#5d5a38'],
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
  return new LatheGeometry(points, sides);
}

function lump(random: () => number): BufferGeometry {
  const shell = new IcosahedronGeometry(1, 0);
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
    point.multiplyScalar(1 + (random() * 2 - 1) * BROADLEAF.lump);
    position.setXYZ(index, point.x, point.y, point.z);
  }
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  return geometry;
}

function member(kind: TreeKind, random: () => number): BufferGeometry {
  if (kind === 'conifer') return coniferCrown();
  const [x, y, z] = BROADLEAF.radius;
  return lump(random).scale(x, y, z);
}

function treeGeometry(kind: TreeKind): BufferGeometry {
  const random = seeded(BROADLEAF.seed);
  const parts = STANDS[kind].flatMap(([x, z, size], index) => {
    const crown = member(kind, random);
    const conifer = kind === 'conifer';
    crown.scale(size, size, size).translate(x, conifer ? 0 : z, conifer ? z : 0);
    if (conifer) {
      crown.deleteAttribute('uv');
      crown.computeVertexNormals();
    }
    const leaves = painted(crown.toNonIndexed(), CROWN_WHITE);
    if (index > 0 && !conifer) return [leaves];
    const stem = trunk(kind)
      .scale(size, size, size)
      .translate(x, 0, conifer ? z : 0);
    return [leaves, stem.toNonIndexed()];
  });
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
  const lightness =
    LIGHTNESS[0] + (LIGHTNESS[1] - LIGHTNESS[0]) * ((spot.shade * LIGHTNESS_SPREAD) % 1);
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
