import { Matrix4 } from 'three';
import type { Group } from 'three';
import type { Steps } from '@core/scene/pacing';
import { Rig } from '../../../geometry/repair/rig';
import { rod } from '../../../geometry/repair/solids';
import type { Parts, RepairKit, Skin } from '../looks';
import { buildBatch, createBatch } from '../looks';
import { TONE, WARMTH } from '../tones';
import { addDressing, saddle, sensor } from './dressing';
import { addPump, addValve, addWheel, wheelTurn } from './machine';
import { addPipes } from './plumbing';
import { addTank, tankPose } from './tank';

const BONE = { still: 0, wheel: 1, bellows: 2, plate: 3, liquid: 4 } as const;
const BONES = 5;
const PIPE = 0.036;

export interface PumpWorks {
  readonly rig: Rig;
  setWorks(wheelTurn: number, tankFill: number): void;
}

function addSupports(parts: Parts): void {
  saddle(parts, [0.24, 0.46, -0.254], PIPE, 0);
  saddle(parts, [0.52, 0.46, -0.251], PIPE, 0);
  saddle(parts, [-0.1, 0.46, -0.26], PIPE, 0);
  saddle(parts, [-0.12, 0.5, 0.076], PIPE, 0);
  saddle(parts, [0.36, 0.5, 0.076], PIPE, 0);
  sensor(parts, [0.42, 0.46, -0.27], PIPE, [0.03, 0, -0.07]);
  sensor(parts, [-0.16, 0.46, -0.29], PIPE * 0.8, [-0.02, 0, -0.08]);
  sensor(parts, [0.12, 0.5, 0.05], PIPE * 0.8, [0.05, 0, -0.06]);
  parts.add('metal', rod([0.3, 0.44, -0.46], [0.42, 0.44, -0.46], 0.03, 20), TONE.gold);
}

export function* createInside(
  kit: RepairKit,
  skin: Omit<Skin, 'rig'>,
): Steps<{ group: Group; works: PumpWorks }> {
  const rig = new Rig({ bones: BONES, limbs: 0, curves: 0 });
  const parts = createBatch(rig).on(BONE.still).warm(WARMTH.machinery);
  addTank(parts, BONE, BONE.still);
  yield;
  addPump(parts);
  addWheel(parts, BONE.wheel, BONE.still);
  yield;
  addValve(parts);
  addPipes(parts);
  yield;
  addDressing(parts);
  yield;
  addSupports(parts);
  yield;
  const group = buildBatch(kit, parts, 'pump-inside', { ...skin, rig });
  rig.setBone(BONE.still, new Matrix4());
  const setWorks = (turn: number, fill: number) => {
    rig.setBone(BONE.wheel, wheelTurn(turn));
    const { bellows, plate, liquid } = tankPose(fill);
    rig.setBone(BONE.bellows, bellows);
    rig.setBone(BONE.plate, plate);
    rig.setBone(BONE.liquid, liquid);
  };
  setWorks(0, 1);
  return { group, works: { rig, setWorks } };
}
