import { Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Intersection } from 'three';
import { describe, expect, it } from 'vitest';
import { OPENNESS_UNIFORM, blocksLabels, isCutAway } from './cut';

const HARMONY_TOP = new Vector3(7.5, -2.5, 0);
const HARMONY_BOTTOM = new Vector3(7.5, -6.9, 0);
const KIBO_AFT = new Vector3(8.45, -4.7, -5);
const KIBO_FORWARD = new Vector3(12.75, -4.7, -5);

describe('isCutAway', () => {
  it('opens the upper and near side of the modules only', () => {
    expect(isCutAway(HARMONY_TOP, 1)).toBe(true);
    expect(isCutAway(KIBO_AFT, 1)).toBe(true);
    expect(isCutAway(HARMONY_BOTTOM, 1)).toBe(false);
    expect(isCutAway(KIBO_FORWARD, 1)).toBe(false);
  });

  it('leaves everything in place while closed', () => {
    expect(isCutAway(HARMONY_TOP, 0)).toBe(false);
  });

  it('spares the truss above the modules', () => {
    expect(isCutAway(new Vector3(0, -1.6, 0), 1)).toBe(false);
  });
});

describe('walls in front of a label', () => {
  const wall = new MeshBasicMaterial();
  const openness = { value: 1 };
  const hit = (material: MeshBasicMaterial) =>
    ({ object: new Mesh(undefined, material), point: HARMONY_TOP }) as unknown as Intersection;

  it('block it only while they are drawn', () => {
    wall.userData[OPENNESS_UNIFORM] = openness;
    expect(blocksLabels(hit(wall))).toBe(false);
    openness.value = 0;
    expect(blocksLabels(hit(wall))).toBe(true);
    expect(blocksLabels(hit(new MeshBasicMaterial()))).toBe(true);
  });
});
