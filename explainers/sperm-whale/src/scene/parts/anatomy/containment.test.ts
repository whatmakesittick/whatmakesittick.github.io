import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { beforeAll, describe, expect, it } from 'vitest';
import { headRemap, remapGeometry, remapJoints } from '../whale/bodyShape';
import { NEUTRAL_BODY_POSE } from '../contracts';
import { decodeWhaleMesh } from '../whale/meshData';
import type { BodyGeometry, WhaleMeshSet } from '../whale/meshData';
import { BodyRig } from '../whale/motion/bodyRig';
import { MOTHER } from '../whale/variants';
import { ROCK_PIVOT_SHARE } from '../whale/whale';
import { whaleMeshData } from '../whale/whaleMesh.data';
import { boneFollow } from './anatomy';
import { PART_SPECS } from './catalog';
import { loadAnatomyMesh } from './loadAnatomyMesh';

const AXES = 3;
const PHASES = 8;

interface Posed {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
}

function createPoser(
  body: WhaleMeshSet,
  parts: Readonly<Record<string, BodyGeometry>>,
): (phase: number) => Record<string, Posed> {
  const map = headRemap(body.headShare, MOTHER.headShare);
  const sources = Object.entries(parts).map(
    ([id, part]) => [id, remapGeometry(part, map, body.lengthM)] as const,
  );
  const rig = new BodyRig({
    joints: remapJoints(body, map),
    jointShares: body.jointShares.map(map),
    lengthM: body.lengthM,
    skin: remapGeometry(body.parts.skin, map, body.lengthM),
    stroke: MOTHER.stroke,
    jawHingeShare: MOTHER.jawHingeShare,
    rockPivotShare: ROCK_PIVOT_SHARE,
  });
  const prepared = sources.map(
    ([id, source]) => [id, rig.prepare(source, id === 'skin' ? 'skin' : boneFollow(id))] as const,
  );
  return (phase) => {
    rig.pose({ ...NEUTRAL_BODY_POSE, strokePhase: phase, strokeAmplitude: 1 });
    return Object.fromEntries(
      prepared.map(([id, part]) => {
        const positions = new Float32Array(part.source.positions.length);
        const normals = new Float32Array(part.source.normals.length);
        rig.skin(part, positions, normals);
        return [id, { positions, normals }];
      }),
    );
  };
}

function skinTree(positions: Float32Array, indices: Uint16Array): MeshBVH {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setIndex(new BufferAttribute(indices.slice(), 1));
  return new MeshBVH(geometry);
}

const RAYS = [new Vector3(0.3, 1, 0.2), new Vector3(-0.4, -1, 0.3), new Vector3(0.2, 0.3, -1)].map(
  (direction) => direction.normalize(),
);
const MAJORITY = 2;

function outsideCount(tree: MeshBVH, points: Float32Array): number {
  const ray = new Ray();
  let outside = 0;
  for (let v = 0; v < points.length / AXES; v++) {
    ray.origin.fromArray(points, v * AXES);
    let votes = 0;
    for (const direction of RAYS) {
      ray.direction.copy(direction);
      if (tree.raycast(ray, DoubleSide).length % 2 === 0) votes++;
    }
    if (votes >= MAJORITY) outside++;
  }
  return outside;
}

describe('anatomy stays inside the skin', () => {
  let body: WhaleMeshSet;
  let anatomy: WhaleMeshSet;

  beforeAll(async () => {
    body = decodeWhaleMesh(whaleMeshData);
    anatomy = await loadAnatomyMesh();
  });

  it('keeps every organs view part inside the skin through the stroke', () => {
    const organsView = Object.keys(anatomy.parts).filter((id) => PART_SPECS[id]?.views.organs);
    const report: Record<string, number[]> = {};
    const pose = createPoser(body, { skin: body.parts.skin, ...anatomy.parts });
    for (let step = 0; step < PHASES; step++) {
      const posed = pose(step / PHASES);
      const skin = posed.skin.positions;
      const tree = skinTree(skin, body.parts.skin.indices);
      for (const id of Object.keys(anatomy.parts)) {
        (report[id] ??= []).push(outsideCount(tree, posed[id].positions));
      }
    }
    console.log('anatomy vertices outside the skin per phase', JSON.stringify(report));
    for (const id of organsView) expect(Math.max(...report[id]), id).toBe(0);
  });
});
