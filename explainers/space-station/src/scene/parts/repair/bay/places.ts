import { Matrix4, Quaternion, Vector3 } from 'three';
import { spot, vec } from '../../../geometry/repair/solids';
import type { Point3 } from '../../../geometry/repair/solids';
import { FLUID_PORTS, PLUG_PORTS, PORT_LEAN } from '../dimensions';

export const BAY = {
  front: 0.72,
  back: -0.72,
  railZ: 0.8,
  postX: 1.02,
  left: -1.55,
  right: 2.35,
} as const;

export const JUMPER_BOX: Point3 = [1.8, 0.885, -0.95];
const MATED = 0.118;
const QUARTER = Math.PI / 2;
const UP = new Vector3(0, 1, 0);

export const HOSE_LENGTH = 1.16;
export const CABLE_LENGTH = 0.62;

export const HOSE_ROOTS: readonly Matrix4[] = FLUID_PORTS.map(({ at: [, , z] }, i) =>
  spot([1.34, 0.42, z * 0.92 - 0.02 * i], 0, 0, -0.08),
);

export const HOSE_ON_PUMP: readonly Matrix4[] = FLUID_PORTS.map(({ at: [x, y, z] }) => {
  const lean = -PORT_LEAN;
  return spot(
    [x + Math.sin(lean) * MATED * 0.55, y + Math.cos(lean) * MATED * 0.55, z],
    0,
    0,
    PORT_LEAN,
  );
});

const BOX_PORTS: readonly Point3[] = [-0.15, -0.05, 0.05, 0.15].map((x) => [x, 0.1, 0.2]);

export const HOSE_ON_BOX: readonly Matrix4[] = BOX_PORTS.map(([x, y, z]) =>
  spot([JUMPER_BOX[0] + x, JUMPER_BOX[1] + y, JUMPER_BOX[2] + z], QUARTER * 0.62),
);

function looseEnd(place: Point3, mouth: Point3): Matrix4 {
  const back = vec(mouth).normalize().negate();
  return new Matrix4()
    .makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(UP, back))
    .setPosition(...place);
}

export const HOSE_FREE: readonly Matrix4[] = [
  looseEnd([1.3, 1.12, -0.62], [0.1, 0.45, -0.9]),
  looseEnd([1.2, 1.24, -0.34], [-0.2, 0.7, -0.7]),
  looseEnd([1.13, 1.16, 0.2], [-0.35, 0.6, 0.72]),
  looseEnd([1.24, 0.98, 0.52], [-0.05, 0.35, 0.94]),
];

export const mouthOf = (end: Matrix4): Matrix4 =>
  end.clone().multiply(spot([0, -MATED, 0], Math.PI));

export const CABLE_ROOTS: readonly Matrix4[] = [0.3, 0.36, 0.42, 0.48, 0.54].map((z) =>
  spot([1.2, 0.58, z]),
);

export const PLUG_ON_PUMP: readonly Matrix4[] = PLUG_PORTS.map(([x, y, z]) =>
  spot([x, y + 0.02, z]),
);

export const PLUG_FREE: readonly Matrix4[] = [
  looseEnd([1.14, 0.9, 0.36], [-0.5, 0.7, 0.3]),
  looseEnd([1.24, 0.98, 0.42], [0.3, 0.8, 0.4]),
  looseEnd([1.1, 0.95, 0.56], [-0.3, 0.6, 0.7]),
  looseEnd([1.22, 0.88, 0.66], [0.2, 0.4, 0.9]),
  looseEnd([1.12, 0.86, 0.74], [-0.2, 0.3, 0.9]),
];
