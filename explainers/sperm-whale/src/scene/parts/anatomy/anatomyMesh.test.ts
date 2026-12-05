import { beforeAll, describe, expect, it } from 'vitest';
import { decodeWhaleMesh } from '../whale/meshData';
import type { WhaleMeshSet } from '../whale/meshData';
import { whaleMeshData } from '../whale/whaleMesh.data';
import { PART_SPECS } from './catalog';
import { loadAnatomyMesh } from './loadAnatomyMesh';

const AXES = 3;
const REGION_CHANNELS = 2;
const ANATOMY_PARTS = [
  'skull',
  'jaw',
  'spine',
  'ribs',
  'shoulderBlades',
  'flipperBones',
  'airway',
  'lungs',
  'stomachs',
  'heart',
  'spermacetiOrgan',
  'junk',
  'liver',
  'spleen',
  'kidneys',
  'intestines',
  'pancreas',
  'gallbladder',
];
const RIB_PAIRS = 10;
const LUNG_PIVOT_MAX_GAP_M = 0.6;

describe('anatomy mesh data', () => {
  let anatomy: WhaleMeshSet;
  let body: WhaleMeshSet;

  beforeAll(async () => {
    anatomy = await loadAnatomyMesh();
    body = decodeWhaleMesh(whaleMeshData);
  });

  it('decodes every organ and bone in a fixed order, each with a look', () => {
    expect(Object.keys(anatomy.parts)).toEqual(ANATOMY_PARTS);
    for (const id of ANATOMY_PARTS) expect(PART_SPECS[id], id).toBeDefined();
  });

  it('shares the skin frame and spine chain', () => {
    expect(anatomy.lengthM).toBe(body.lengthM);
    expect(anatomy.headShare).toBe(body.headShare);
    expect(Array.from(anatomy.joints)).toEqual(Array.from(body.joints));
    expect(Array.from(anatomy.jointShares)).toEqual(Array.from(body.jointShares));
  });

  it('gives every part valid triangles, unit normals, body coordinates and bones', () => {
    const joints = anatomy.joints.length / 2;
    for (const [id, part] of Object.entries(anatomy.parts)) {
      expect(part.positions.length, id).toBe(part.vertexCount * AXES);
      expect(part.indices.length % AXES, id).toBe(0);
      expect(Math.max(...part.indices), id).toBeLessThan(part.vertexCount);
      expect(part.coordinates.length, id).toBe(part.vertexCount * 2);
      for (let i = 0; i < part.normals.length; i += AXES) {
        const length = Math.hypot(part.normals[i], part.normals[i + 1], part.normals[i + 2]);
        expect(length, id).toBeCloseTo(1, 2);
      }
      part.bones.forEach((bone) => expect(bone, id).toBeLessThan(joints));
    }
  });

  it('marks each rib vertex with its pair and its distance from the spine', () => {
    const { regions, vertexCount } = anatomy.parts.ribs;
    const pairs = new Set<number>();
    let free = 0;
    for (let v = 0; v < vertexCount; v++) {
      pairs.add(regions[v * REGION_CHANNELS]);
      if (regions[v * REGION_CHANNELS + 1] > 0) free++;
    }
    expect(Math.max(...pairs)).toBe(RIB_PAIRS);
    expect(pairs.has(0)).toBe(false);
    expect(free).toBeGreaterThan(vertexCount / 2);
  });

  it('pins one lung pivot on each side of the airway', () => {
    const { lungLeft, lungRight } = anatomy.points;
    expect(lungLeft[2]).toBeLessThan(0);
    expect(lungRight[2]).toBeGreaterThan(0);
    expect(Math.hypot(lungLeft[0] - lungRight[0], lungLeft[1] - lungRight[1])).toBeLessThan(
      LUNG_PIVOT_MAX_GAP_M,
    );
  });
});
