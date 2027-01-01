import { Matrix4, Quaternion, Vector3 } from 'three';
import { toRadians } from '@core/math';
import { TRIPOD } from '../constants';
import { SKINS } from '../finishes';
import type { Point, Solids } from '../geometry/solids';
import { flatAt } from '../geometry/relief';
import type { Relief } from '../geometry/relief';

const HEAD_M = 1.22;
const SPREAD_M = 0.52;
const LEGS = [0.4, 2.5, 4.6] as const;
const AIM = { azimuthDeg: 20, heightDeg: 34 } as const;
const BODY = { wide: 0.142, high: 0.098, deep: 0.062 } as const;
const SCREEN = { wide: 0.084, high: 0.058 } as const;

export function addTripod(solids: Solids, { height }: Relief): void {
  const [x, z] = flatAt(TRIPOD);
  solids.from(new Matrix4().makeTranslation(x, height(x, z), z));
  const top: Point = [0, HEAD_M, 0];
  LEGS.forEach((turn) => {
    const foot: Point = [Math.cos(turn) * SPREAD_M, -0.03, Math.sin(turn) * SPREAD_M];
    const knee: Point = [foot[0] * 0.48, HEAD_M * 0.52, foot[2] * 0.48];
    solids.rod(knee, top, 0.017, SKINS.leg);
    solids.rod(foot, knee, 0.011, SKINS.leg);
  });
  solids.rod([0, HEAD_M - 0.18, 0], [0, HEAD_M + 0.07, 0], 0.02, SKINS.leg, 0.028);
  const aim = new Quaternion()
    .setFromAxisAngle(new Vector3(0, 1, 0), -toRadians(AIM.azimuthDeg))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), toRadians(AIM.heightDeg)));
  solids.from(
    new Matrix4().compose(
      new Vector3(x, height(x, z) + HEAD_M + 0.07, z),
      aim,
      new Vector3(1, 1, 1),
    ),
  );
  const { wide, high, deep } = BODY;
  solids.box([0, 0, 0], [wide, high, deep], SKINS.body);
  solids.box([0, high, -0.005], [0.05, 0.026, 0.045], SKINS.body);
  solids.box([wide * 0.42, 0.008, -deep * 0.62], [0.03, high * 0.86, 0.03], SKINS.grip);
  solids.rod(
    [-0.012, high * 0.48, -deep / 2],
    [-0.012, high * 0.48, -0.115],
    0.036,
    SKINS.body,
    0.041,
    14,
  );
  const back = deep / 2 + 0.002;
  const [left, low] = [-0.056, 0.02];
  solids.face(
    [
      [left, low, back],
      [left + SCREEN.wide, low, back],
      [left + SCREEN.wide, low + SCREEN.high, back],
      [left, low + SCREEN.high, back],
    ],
    SKINS.screen,
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ],
  );
  solids.box([0.05, 0.079, deep / 2], [0.007, 0.006, 0.005], SKINS.lamp);
}
