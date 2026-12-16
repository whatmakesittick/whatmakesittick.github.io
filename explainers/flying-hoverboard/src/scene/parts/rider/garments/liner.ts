import { Vector3 } from 'three';
import type { Figure } from '@core/figure';
import type { Steps } from '@core/scene/pacing';
import { CHANNELS } from './fields';
import type { RiderFields } from './fields';
import { BODY, ShellMesh, bodyPatch, clipPatch, recordCount, shellInfluence, vec } from './shell';

const R = { ...BODY, field: 9, weights: 10 } as const;
const HIDDEN_CHANNEL = 3;
const LINER_M = 0.002;
const SKULL = /^c_(head|jaw|teeth|tongue)|_eye/;
const FOREARM = /^([lr])_(lowarm|wrist|pinky|ring|middle|index|thumb)/;
const COLLAR = /^c_(neck|spine)|_(clavicle|uparm)/;

function remap(name: string): string {
  if (SKULL.test(name)) return 'c_head';
  const arm = FOREARM.exec(name);
  if (arm) return `${arm[1]}_wrist`;
  return COLLAR.test(name) ? name : 'root';
}

export function* linerSteps(figure: Figure, fields: RiderFields): Steps<ShellMesh> {
  const influence = shellInfluence(figure, remap);
  const shown = (v: number): number[] => [-fields.garments[v * CHANNELS + HIDDEN_CHANNEL]];
  const body = bodyPatch(figure, influence, shown);
  yield;
  const patch = clipPatch(body, R.field);
  yield;
  const point = new Vector3();
  const normal = new Vector3();
  for (let v = 0; v < recordCount(patch); v++) {
    vec(patch, v, 0, point)
      .addScaledVector(vec(patch, v, R.normal, normal), LINER_M)
      .toArray(patch.records, v * patch.stride);
  }
  return new ShellMesh(figure, patch, influence.joints, R.weights);
}
