import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Object3D,
  TubeGeometry,
  Vector3,
  Vector4,
} from 'three';
import type { BufferGeometry } from 'three';
import { JACK_PAIRS } from '../../../model/constants';
import { JACK_LAYOUT, SHIELD, jackAzimuthDeg } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf, meshOf, merged } from '../context';
import type { PartContext } from '../context';
import { box, paint, rgb, rod, sweep, v2 } from './geometry';
import { lampLit } from './shading';
import type { LampLook } from './shading';

const BASE_Z = SHIELD.thrustRingZ;
const HEAD_Z = -6.7;
const PAIR_HALF_DEG = 2.3;
const BODY_R = 0.21;
const ROD_R = 0.12;
export const SHOE = { depth: 0.24, width: 1.05, height: 0.5 } as const;
const ANCHOR_PAIR = 23;
const JACK_LAMPS = {
  uLamps: {
    value: [
      new Vector4(2.5, 4, -10, 9),
      new Vector4(13, 10, -17, 16),
      new Vector4(0, -1.5, -8.2, 8),
    ],
  },
};
const ROD_LOOK: LampLook = { gain: 0.35, wrap: 0.6, shine: 22, spec: 2.2 };
const BODY_LOOK: LampLook = { gain: 0.55, wrap: 0.4, shine: 10, spec: 0.12 };

function polarAt(azDeg: number, r: number, z: number): Vector3 {
  const az = (azDeg * Math.PI) / 180;
  return new Vector3(Math.sin(az) * r, Math.cos(az) * r, z);
}

function frame(): BufferGeometry {
  const paintDark = rgb('#ffffff');
  const ringProfile = v2([
    [6.55, BASE_Z],
    [7.55, BASE_Z],
    [7.55, BASE_Z + 0.5],
    [7.25, BASE_Z + 0.5],
    [7.25, BASE_Z + 0.12],
    [6.55, BASE_Z + 0.12],
  ]);
  const headProfile = v2([
    [6.8, HEAD_Z - 0.3],
    [7.5, HEAD_Z - 0.3],
    [7.5, HEAD_Z],
    [6.8, HEAD_Z],
  ]);
  const whole = [() => 0, () => Math.PI * 2] as const;
  const parts = [
    sweep(ringProfile, whole, { steps: 84, caps: false, shade: () => paintDark }),
    sweep(headProfile, whole, { steps: 112, caps: false, shade: () => paintDark }),
  ];
  const hoseRgb = rgb('#3a3d40');
  for (let pair = 0; pair < JACK_PAIRS; pair += 1) {
    [-1, 1].forEach((side) => {
      const az = jackAzimuthDeg(pair) + side * PAIR_HALF_DEG;
      const back = polarAt(az, JACK_LAYOUT.radius, BASE_Z);
      const front = polarAt(az, JACK_LAYOUT.radius, HEAD_Z - 0.3);
      parts.push(rod(back, front, BODY_R, paintDark, 8, true));
      parts.push(
        rod(
          back.clone().setZ(BASE_Z - 0.02),
          back.clone().setZ(BASE_Z + 0.35),
          BODY_R + 0.05,
          paintDark,
          8,
          true,
        ),
      );
    });
    const az = jackAzimuthDeg(pair);
    const start = polarAt(az + PAIR_HALF_DEG, JACK_LAYOUT.radius - 0.28, BASE_Z + 0.4);
    const mid = polarAt(az, JACK_LAYOUT.radius - 0.42, -8.4);
    const end = polarAt(az - PAIR_HALF_DEG, JACK_LAYOUT.radius - 0.3, HEAD_Z - 0.4);
    const hose = new TubeGeometry(new CatmullRomCurve3([start, mid, end]), 5, 0.045, 4, false);
    parts.push(paint(hose, hoseRgb));
    parts.push(
      box([0.3, 0.16, 0.5], polarAt(az, JACK_LAYOUT.radius - 0.4, BASE_Z + 0.3).toArray(), hoseRgb),
    );
  }
  return merged(parts);
}

function shoe(): BufferGeometry {
  const plate = new BoxGeometry(SHOE.width, SHOE.height, SHOE.depth);
  const joints = [-1, 1].map((side) =>
    new CylinderGeometry(ROD_R + 0.05, ROD_R + 0.07, 0.16, 8, 1, true)
      .rotateX(Math.PI / 2)
      .translate(side * 0.29, 0, SHOE.depth / 2 + 0.08),
  );
  return merged([plate, ...joints].map((g) => paint(g, rgb('#ffffff'))));
}

export interface Jacks {
  readonly root: Group;
  readonly anchor: Object3D;
  setStrokes(strokes: readonly number[]): void;
}

export function buildJacks(context: PartContext): Jacks {
  const bodyFinish = { ...FINISH.jackCylinder, vertexColors: true };
  const bodyMaterial = lampLit(
    materialOf(context, 'jacks', bodyFinish),
    'jackBody',
    JACK_LAMPS,
    BODY_LOOK,
  );
  const body = meshOf(context, frame(), bodyMaterial);
  const rodGeometry = new CylinderGeometry(ROD_R, ROD_R, 1, 14, 1, true)
    .rotateX(Math.PI / 2)
    .translate(0, 0, -0.5);
  const rods = instancedOf(
    context,
    rodGeometry,
    lampLit(materialOf(context, 'jacks', FINISH.jackRod), 'jackRod', JACK_LAMPS, ROD_LOOK),
    JACK_PAIRS * 2,
  );
  const shoes = instancedOf(
    context,
    shoe(),
    lampLit(
      materialOf(context, 'jacks', { ...FINISH.machineDark, vertexColors: true }),
      'jackShoe',
      JACK_LAMPS,
      BODY_LOOK,
    ),
    JACK_PAIRS,
  );
  const root = new Group();
  root.name = 'jacks';
  const anchor = new Object3D();
  anchor.position.copy(polarAt(jackAzimuthDeg(ANCHOR_PAIR), JACK_LAYOUT.radius, -11));
  root.add(body, rods, shoes, anchor);
  const dummy = new Object3D();
  return {
    root,
    anchor,
    setStrokes(strokes) {
      strokes.forEach((stroke, pair) => {
        const az = jackAzimuthDeg(pair);
        const length = Math.max(0.05, stroke - SHOE.depth);
        [-1, 1].forEach((side, k) => {
          dummy.position.copy(polarAt(az + side * PAIR_HALF_DEG, JACK_LAYOUT.radius, BASE_Z));
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, length);
          dummy.updateMatrix();
          rods.setMatrixAt(pair * 2 + k, dummy.matrix);
        });
        dummy.position.copy(polarAt(az, JACK_LAYOUT.radius, BASE_Z - stroke + SHOE.depth / 2));
        dummy.rotation.set(0, 0, -(az * Math.PI) / 180);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        shoes.setMatrixAt(pair, dummy.matrix);
      });
      rods.instanceMatrix.needsUpdate = true;
      shoes.instanceMatrix.needsUpdate = true;
      rods.computeBoundingSphere();
      shoes.computeBoundingSphere();
    },
  };
}
