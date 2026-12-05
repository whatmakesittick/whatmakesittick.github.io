import { describe, expect, it } from 'vitest';
import { SpineChain } from './spineChain';

const JOINTS = Float32Array.from([2, 0, 2, 0, 0, 0, -2, 0]);
const BONES = JOINTS.length / 2;
const ANCHOR_X = 1;
const SOURCE = {
  bones: Uint8Array.from([0, 1, 1, 2, 3, 3]),
  weights: Float32Array.from([1, 0.5, 1]),
};
const POSITIONS = Float32Array.from([3, 1, 0.5, 1, -0.5, 0, -3, 0.2, 0]);
const NORMALS = Float32Array.from([0, 1, 0, 0, -1, 0, 0, 0, 1]);
const BEND = 0.3;
const TURN = 0.25;

function chainWith(pitch: number[], yaw: number[] = Array(BONES).fill(0)): SpineChain {
  const chain = new SpineChain(JOINTS, ANCHOR_X);
  chain.pose({ pitch, yaw });
  return chain;
}

function skinned(chain: SpineChain): { positions: Float32Array; normals: Float32Array } {
  const positions = new Float32Array(POSITIONS.length);
  const normals = new Float32Array(NORMALS.length);
  chain.skin(SOURCE, POSITIONS, NORMALS, positions, normals);
  return { positions, normals };
}

describe('spine chain', () => {
  it('keeps the rest shape with no bend', () => {
    const { positions, normals } = skinned(chainWith([0, 0, 0, 0]));
    positions.forEach((value, i) => expect(value).toBeCloseTo(POSITIONS[i], 6));
    normals.forEach((value, i) => expect(value).toBeCloseTo(NORMALS[i], 6));
  });

  it('holds the anchor still while the bones bend', () => {
    const chain = chainWith([0, BEND, -BEND, BEND]);
    const out = new Float32Array(3);
    chain.transformPoint({ boneA: 1, boneB: 1, weightA: 1 }, ANCHOR_X, 0, 0, out);
    expect(out[0]).toBeCloseTo(ANCHOR_X, 6);
    expect(out[1]).toBeCloseTo(0, 6);
  });

  it('drops the tail end of a bone with a positive pitch', () => {
    const { positions } = skinned(chainWith([0, 0, 0, BEND]));
    expect(positions[7]).toBeLessThan(POSITIONS[7]);
  });

  it('swings the tail end to her left with a negative yaw', () => {
    const { positions } = skinned(chainWith([0, 0, 0, 0], [0, 0, 0, -TURN]));
    expect(positions[8]).toBeLessThan(0);
    expect(positions[7]).toBeCloseTo(POSITIONS[7], 6);
  });

  it('keeps the normals unit length', () => {
    const { normals } = skinned(chainWith([0, BEND, BEND, -BEND], [0, TURN, -TURN, TURN]));
    for (let v = 0; v < normals.length; v += 3) {
      expect(Math.hypot(normals[v], normals[v + 1], normals[v + 2])).toBeCloseTo(1, 6);
    }
  });
});
