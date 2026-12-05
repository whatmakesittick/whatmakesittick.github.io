import { smoothstep } from '@core/math';
import { HEAD_BONE, NECK_JOINT } from '../spineChain';
import type { BoneBlend, SkinSource } from '../spineChain';

const AXES = 3;
const PAIR = 2;

export class ShareBlend {
  readonly centres: Float32Array;

  constructor(jointShares: readonly number[]) {
    const centres = Float32Array.from(jointShares, (share, bone) =>
      bone + 1 < jointShares.length ? (share + jointShares[bone + 1]) / 2 : (share + 1) / 2,
    );
    centres[HEAD_BONE] = 2 * jointShares[NECK_JOINT] - centres[NECK_JOINT];
    this.centres = centres;
  }

  at(share: number): BoneBlend {
    const { centres } = this;
    const last = centres.length - 1;
    if (share <= centres[HEAD_BONE]) return { boneA: HEAD_BONE, boneB: HEAD_BONE, weightA: 1 };
    if (share >= centres[last]) return { boneA: last, boneB: last, weightA: 1 };
    let bone = HEAD_BONE;
    while (share > centres[bone + 1]) bone++;
    return {
      boneA: bone,
      boneB: bone + 1,
      weightA: 1 - smoothstep(share, centres[bone], centres[bone + 1]),
    };
  }

  skinSource(positions: Float32Array, lengthM: number): SkinSource {
    const count = positions.length / AXES;
    const bones = new Uint8Array(count * PAIR);
    const weights = new Float32Array(count);
    for (let v = 0; v < count; v++) {
      const blend = this.at((lengthM / 2 - positions[v * AXES]) / lengthM);
      bones[v * PAIR] = blend.boneA;
      bones[v * PAIR + 1] = blend.boneB;
      weights[v] = blend.weightA;
    }
    return { bones, weights };
  }
}
