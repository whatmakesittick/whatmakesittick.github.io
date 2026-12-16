import { CylinderGeometry, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { RestFrame } from '@core/figure/body/restFrame';

interface Blocker {
  readonly joint: string;
  readonly geometry: BufferGeometry;
}

type Limb = readonly [from: string, to: string, radiusM: number];

const SEGMENTS = 8;
const UP = new Vector3(0, 1, 0);
const LIMBS: readonly Limb[] = [
  ['root', 'c_neck', 0.15],
  ['r_upleg', 'r_lowleg', 0.085],
  ['l_upleg', 'l_lowleg', 0.085],
  ['r_lowleg', 'r_foot', 0.075],
  ['l_lowleg', 'l_foot', 0.075],
];

export function limbBlockers(frame: RestFrame): Blocker[] {
  return LIMBS.map(([joint, to, radius]) => {
    const start = frame.joint(joint);
    const axis = frame.joint(to).sub(start);
    const length = axis.length();
    const middle = start.addScaledVector(axis, 0.5);
    const geometry = new CylinderGeometry(radius, radius, length, SEGMENTS)
      .applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis.normalize()))
      .translate(middle.x, middle.y, middle.z);
    return { joint, geometry };
  });
}
