import { describe, expect, it } from 'vitest';
import { decodeWhaleMesh } from './meshData';
import { whaleMeshData } from './whaleMesh.data';

const AXES = 3;
const BODY_JOINTS = 13;

describe('whale mesh data', () => {
  const mesh = decodeWhaleMesh(whaleMeshData);
  const skin = mesh.parts.skin;

  it('decodes the skin and the eyes', () => {
    expect(Object.keys(mesh.parts)).toEqual(['skin', 'eyes']);
    expect(skin.positions.length).toBe(skin.vertexCount * AXES);
    expect(Math.max(...skin.indices)).toBeLessThan(skin.vertexCount);
  });

  it('spans the body length from snout to notch', () => {
    let front = -Infinity;
    for (let i = 0; i < skin.positions.length; i += AXES)
      front = Math.max(front, skin.positions[i]);
    expect(front).toBeCloseTo(mesh.lengthM / 2, 2);
  });

  it('gives every vertex body coordinates and two bones of the chain', () => {
    expect(mesh.joints.length / 2).toBe(BODY_JOINTS);
    skin.coordinates.forEach((value, i) => {
      if (i % 2 === 0) expect(value).toBeGreaterThanOrEqual(0);
      if (i % 2 === 0) expect(value).toBeLessThanOrEqual(1);
      if (i % 2 === 1) expect(Math.abs(value)).toBeLessThanOrEqual(Math.PI + 1e-6);
    });
    skin.bones.forEach((bone) => expect(bone).toBeLessThan(BODY_JOINTS));
    skin.weights.forEach((weight) => expect(weight).toBeGreaterThanOrEqual(0));
  });

  it('has unit normals', () => {
    for (let i = 0; i < skin.normals.length; i += AXES) {
      const length = Math.hypot(skin.normals[i], skin.normals[i + 1], skin.normals[i + 2]);
      expect(length).toBeCloseTo(1, 4);
    }
  });
});
