import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { NEUTRAL_BODY_POSE } from '../contracts';
import type { WhaleBodyPose } from '../contracts';
import { headRemap, remapGeometry, remapJoints } from '../whale/bodyShape';
import { decodeWhaleMesh } from '../whale/meshData';
import type { BodyGeometry } from '../whale/meshData';
import type { BodyRig } from '../whale/motion/bodyRig';
import { buildBodyRig } from '../whale/motion/bodyRig';
import { runNow } from '@core/scene/pacing';
import type { RigPart } from '../whale/motion/localRig';
import { MOTHER } from '../whale/variants';
import { ROCK_PIVOT_SHARE } from '../whale/whale';
import { whaleMeshData } from '../whale/whaleMesh.data';
import { boneFollow } from './anatomy';
import { loadAnatomyMesh } from './loadAnatomyMesh';

const AXES = 3;
const PAIRS = 60;
const RIGID_TOLERANCE_M = 1e-3;
const STILL_M = 1e-5;
const JAW_TIP_DROP_M = 0.5;
const FLIPPER_SHARE_OF_SKIN = 0.6;
const SAME_WAY = 0.8;
const BONES = ['skin', 'jaw', 'skull', 'flipperBones'] as const;

type BoneId = (typeof BONES)[number];

function centroidOf(positions: Float32Array, keep: (v: number) => boolean): Vector3 {
  const sum = new Vector3();
  let count = 0;
  for (let v = 0; v < positions.length / AXES; v++) {
    if (!keep(v)) continue;
    sum.add(new Vector3().fromArray(positions, v * AXES));
    count++;
  }
  return sum.divideScalar(count);
}

describe('anatomy bones follow the local bones', () => {
  let rig: BodyRig;
  const prepared = new Map<BoneId, RigPart>();

  function posed(id: BoneId, pose: Partial<WhaleBodyPose>): Float32Array {
    const part = prepared.get(id)!;
    const positions = new Float32Array(part.source.positions.length);
    rig.pose({ ...NEUTRAL_BODY_POSE, ...pose });
    rig.skin(part, positions, new Float32Array(positions.length));
    return positions;
  }

  beforeAll(async () => {
    const body = decodeWhaleMesh(whaleMeshData);
    const anatomy = await loadAnatomyMesh();
    const map = headRemap(body.headShare, MOTHER.headShare);
    const remapped = (part: BodyGeometry) => remapGeometry(part, map, body.lengthM);
    const skin = remapped(body.parts.skin);
    rig = runNow(
      buildBodyRig({
        joints: remapJoints(body, map),
        jointShares: body.jointShares.map(map),
        lengthM: body.lengthM,
        skin,
        stroke: MOTHER.stroke,
        jawHingeShare: MOTHER.jawHingeShare,
        rockPivotShare: ROCK_PIVOT_SHARE,
      }),
    );
    prepared.set('skin', rig.prepare(skin, 'skin'));
    for (const id of BONES.slice(1)) {
      prepared.set(id, rig.prepare(remapped(anatomy.parts[id]), boneFollow(id)));
    }
  });

  it('turns the whole jaw bone with the jaw and leaves the skull still', () => {
    const shut = posed('jaw', {});
    const open = posed('jaw', { jawOpen: 1 });
    const count = shut.length / AXES;
    const a = new Vector3();
    const b = new Vector3();
    for (let k = 0; k < PAIRS; k++) {
      const i = Math.floor((k * count) / PAIRS);
      const j = count - 1 - i;
      const before = a.fromArray(shut, i * AXES).distanceTo(b.fromArray(shut, j * AXES));
      const after = a.fromArray(open, i * AXES).distanceTo(b.fromArray(open, j * AXES));
      expect(Math.abs(after - before)).toBeLessThan(RIGID_TOLERANCE_M);
    }
    let tip = 0;
    for (let v = 1; v < count; v++) if (shut[v * AXES] > shut[tip * AXES]) tip = v;
    expect(shut[tip * AXES + 1] - open[tip * AXES + 1]).toBeGreaterThan(JAW_TIP_DROP_M);
    const skullShut = posed('skull', {});
    const skullOpen = posed('skull', { jawOpen: 1 });
    skullShut.forEach((value, i) => expect(Math.abs(value - skullOpen[i])).toBeLessThan(STILL_M));
  });

  it('swings the flipper bones with the flippers', () => {
    const skinPart = prepared.get('skin')!;
    const inFlipper = (v: number) => skinPart.flipper[v] > 0.9;
    const skinMove = centroidOf(posed('skin', { flipper: 1 }), inFlipper).sub(
      centroidOf(posed('skin', {}), inFlipper),
    );
    const all = () => true;
    const boneMove = centroidOf(posed('flipperBones', { flipper: 1 }), all).sub(
      centroidOf(posed('flipperBones', {}), all),
    );
    expect(boneMove.length()).toBeGreaterThan(skinMove.length() * FLIPPER_SHARE_OF_SKIN);
    expect(boneMove.clone().normalize().dot(skinMove.clone().normalize())).toBeGreaterThan(
      SAME_WAY,
    );
  });
});
