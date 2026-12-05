import { describe, expect, it } from 'vitest';
import { SpineChain } from './spineChain';

const JOINTS = Float32Array.from([2, 0, 2, 0, 0, 0, -2, 0]);
const SOURCE = {
  positions: Float32Array.from([3, 1, 0.5, 1, -0.5, 0, -3, 0.2, 0]),
  normals: Float32Array.from([0, 1, 0, 0, -1, 0, 0, 0, 1]),
  bones: Uint8Array.from([0, 1, 1, 2, 3, 3]),
  weights: Float32Array.from([1, 0.5, 1]),
};

function skinned(chain: SpineChain): { positions: Float32Array; normals: Float32Array } {
  const positions = new Float32Array(SOURCE.positions.length);
  const normals = new Float32Array(SOURCE.normals.length);
  chain.skin(SOURCE, positions, normals);
  return { positions, normals };
}

describe('spine chain', () => {
  it('keeps the rest shape with no bend', () => {
    const chain = new SpineChain(JOINTS);
    chain.pose({ angles: [0, 0, 0, 0], originX: 0, originY: 0 });
    const { positions, normals } = skinned(chain);
    SOURCE.positions.forEach((value, i) => expect(positions[i]).toBeCloseTo(value, 6));
    SOURCE.normals.forEach((value, i) => expect(normals[i]).toBeCloseTo(value, 6));
  });

  it('turns the head about the neck joint', () => {
    const chain = new SpineChain(JOINTS);
    chain.pose({ angles: [Math.PI / 2, 0, 0, 0], originX: 0, originY: 0 });
    const { positions } = skinned(chain);
    expect(positions[0]).toBeCloseTo(1, 6);
    expect(positions[1]).toBeCloseTo(1, 6);
  });

  it('carries the bones behind a bent joint along the chain', () => {
    const chain = new SpineChain(JOINTS);
    chain.pose({ angles: [0, 0, Math.PI / 2, Math.PI / 2], originX: 0, originY: 0.5 });
    expect(chain.posed[6]).toBeCloseTo(0, 6);
    expect(chain.posed[7]).toBeCloseTo(-1.5, 6);
    const { positions } = skinned(chain);
    expect(positions[6]).toBeCloseTo(-0.2, 6);
    expect(positions[7]).toBeCloseTo(-2.5, 6);
  });

  it('moves the whole chain with the origin', () => {
    const chain = new SpineChain(JOINTS);
    chain.pose({ angles: [0, 0, 0, 0], originX: 0.3, originY: -0.2 });
    const { positions } = skinned(chain);
    expect(positions[3]).toBeCloseTo(1.3, 6);
    expect(positions[4]).toBeCloseTo(-0.7, 6);
  });
});
