import { CylinderGeometry, Object3D, Vector4 } from 'three';
import { meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import { JACK_PAIRS } from '../../../model/constants';
import { JACK_LAYOUT, SHIELD, jackAzimuthDeg } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf, merged, namedGroup } from '../context';
import type { PartContext } from '../context';
import { WHOLE, at, box, paint, rgb, rod, sweep, v2 } from './geometry';
import type { LampLook } from './shading';
import { lit } from './shading';

const BASE_Z = SHIELD.thrustRingZ;
const HEAD_Z = -6.7;
const PAIR_HALF_DEG = 2.3;
const R = JACK_LAYOUT.radius;
const BODY_R = 0.21;
const ROD_R = 0.12;
const SHOE = { depth: 0.24, width: 1.05, height: 0.5 } as const;
const HOSE = rgb('#3a3d40');
const WHITE = rgb('#ffffff');
const LAMPS = {
  value: [new Vector4(2.5, 4, -10, 9), new Vector4(13, 10, -17, 16), new Vector4(0, -1.5, -8.2, 8)],
};
const BODY_LOOK: LampLook = [0.55, 0.4, 10, 0.12];

function polar(azDeg: number, r: number, z: number) {
  const az = (azDeg * Math.PI) / 180;
  return at(Math.sin(az) * r, Math.cos(az) * r, z);
}

function frame() {
  const ring = (points: [number, number][]) => sweep(v2(points), WHOLE, { steps: 64, caps: false });
  const parts = [
    ring([
      [6.55, BASE_Z],
      [7.55, BASE_Z],
      [7.55, BASE_Z + 0.5],
      [7.25, BASE_Z + 0.5],
      [7.25, BASE_Z + 0.12],
      [6.55, BASE_Z + 0.12],
    ]),
    ring([
      [6.8, HEAD_Z - 0.3],
      [7.5, HEAD_Z - 0.3],
      [7.5, HEAD_Z],
      [6.8, HEAD_Z],
    ]),
  ];
  for (let pair = 0; pair < JACK_PAIRS; pair += 1) {
    const az = jackAzimuthDeg(pair);
    [-1, 1].forEach((side) => {
      const back = polar(az + side * PAIR_HALF_DEG, R, BASE_Z);
      parts.push(
        rod(back, back.clone().setZ(HEAD_Z - 0.3), BODY_R, WHITE, 8, true),
        rod(
          back.clone().setZ(BASE_Z - 0.02),
          back.clone().setZ(BASE_Z + 0.35),
          BODY_R + 0.05,
          WHITE,
          8,
          true,
        ),
      );
    });
    parts.push(box([0.3, 0.16, 0.5], polar(az, R - 0.4, BASE_Z + 0.3).toArray(), HOSE));
  }
  return merged(parts);
}

export function buildJacks(context: PartContext) {
  const material = (finish: object, key: string, look: LampLook) =>
    lit(materialOf(context, 'jacks', { ...FINISH.jackCylinder, ...finish }), key, {
      lamps: LAMPS,
      look,
    });
  const body = meshOf(context, frame(), material({ vertexColors: true }, 'jackBody', BODY_LOOK));
  const rods = instancedOf(
    context,
    new CylinderGeometry(ROD_R, ROD_R, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5),
    material(FINISH.jackRod, 'jackRod', [0.35, 0.6, 22, 2.2]),
    JACK_PAIRS * 2,
  );
  const shoes = instancedOf(
    context,
    merged([
      box([SHOE.width, SHOE.height, SHOE.depth], [0, 0, 0]),
      ...[-1, 1].map((side) =>
        paint(
          new CylinderGeometry(ROD_R + 0.05, ROD_R + 0.07, 0.16, 8, 1, true)
            .rotateX(Math.PI / 2)
            .translate(side * 0.29, 0, SHOE.depth / 2 + 0.08),
        ),
      ),
    ]),
    material({ ...FINISH.machineDark, vertexColors: true }, 'jackShoe', BODY_LOOK),
    JACK_PAIRS,
  );
  const root = namedGroup('jacks', body, rods, shoes);
  const { x, y } = polar(jackAzimuthDeg(23), R, 0);
  const anchor = anchorAt(root, x, y, -11);
  const dummy = new Object3D();
  const place = (
    mesh: typeof rods,
    slot: number,
    azDeg: number,
    z: number,
    tilt: number,
    length: number,
  ) => {
    dummy.position.copy(polar(azDeg, R, z));
    dummy.rotation.set(0, 0, tilt);
    dummy.scale.set(1, 1, length);
    dummy.updateMatrix();
    mesh.setMatrixAt(slot, dummy.matrix);
  };
  return {
    root,
    anchor,
    setStrokes(strokes: readonly number[]) {
      strokes.forEach((stroke, pair) => {
        const az = jackAzimuthDeg(pair);
        [-1, 1].forEach((side, k) =>
          place(
            rods,
            pair * 2 + k,
            az + side * PAIR_HALF_DEG,
            BASE_Z,
            0,
            Math.max(0.05, stroke - SHOE.depth),
          ),
        );
        place(shoes, pair, az, BASE_Z - stroke + SHOE.depth / 2, (-az * Math.PI) / 180, 1);
      });
      [rods, shoes].forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      });
    },
  };
}
