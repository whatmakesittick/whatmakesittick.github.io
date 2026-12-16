import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { RestFrame } from '@core/figure/body/restFrame';
import { toDegrees } from '@core/math';
import { MOTORS_CHOICES, RIDER_KGS } from '../../../../ids';
import type { RiderStance } from '../../../../ids';
import { CYCLE_SECONDS, flightAt } from '../../../../model/flight';
import { RIDER } from '../../../../model/layout';
import { decodeRider } from '../figure/decode';
import { riderData } from '../figure/rider.data';
import { BOOT_SOLE_M } from './legs';
import { PREFIX, SIDES } from './measure';
import { RiderRig } from './riderRig';

const STEP_S = 1;
const FOOT_JOINTS = ['foot', 'ball'];
const MAX_DRIFT_MM = 2;
const MAX_TARGET_MM = 4;
const FRAME_S = 1 / 30;
const MAX_WRIST_MS = 1.6;
const MIN_WRIST_RANGE_M = 0.04;
const SOLE_TOLERANCE_M = 0.008;
const RANGES = {
  knee: [28, 72],
  ankle: [5, 25],
  elbow: [20, 70],
  trunk: [0, 30],
  neck: [30, 65],
} as const;

function createRig(): RiderRig {
  const figure = decodeRider(riderData);
  figure.pose(figure.createParameters());
  return new RiderRig(figure, new RestFrame(figure));
}

function stances(): RiderStance[] {
  const out: RiderStance[] = [];
  RIDER_KGS.forEach((kg) =>
    MOTORS_CHOICES.forEach((motors) => {
      for (let t = 0; t <= CYCLE_SECONDS; t += STEP_S) out.push(flightAt(t, kg, motors).stance);
    }),
  );
  return out;
}

function joint(rig: RiderRig, name: string): Vector3 {
  return new Vector3().fromArray(rig.figure.jointPositions, rig.figure.jointIndex(name) * 3);
}

function angleAt(a: Vector3, b: Vector3, c: Vector3): number {
  return toDegrees(a.clone().sub(b).angleTo(c.clone().sub(b)));
}

function chestYaw(rig: RiderRig): number {
  const across = joint(rig, 'l_uparm').sub(joint(rig, 'r_uparm'));
  return Math.atan2(-across.z, across.x);
}

function headYaw(rig: RiderRig): number {
  const eyes = joint(rig, 'l_eye').add(joint(rig, 'r_eye')).multiplyScalar(0.5);
  const ahead = eyes.sub(joint(rig, 'c_head'));
  return Math.atan2(ahead.x, ahead.z);
}

function readAngles(rig: RiderRig): Record<keyof typeof RANGES, number[]> {
  const knee = SIDES.map((side) => {
    const p = PREFIX[side];
    return (
      180 - angleAt(joint(rig, `${p}_upleg`), joint(rig, `${p}_lowleg`), joint(rig, `${p}_foot`))
    );
  });
  const elbow = SIDES.map((side) => {
    const p = PREFIX[side];
    return (
      180 - angleAt(joint(rig, `${p}_uparm`), joint(rig, `${p}_lowarm`), joint(rig, `${p}_wrist`))
    );
  });
  const ankle = SIDES.map((side) => {
    const p = PREFIX[side];
    const shin = joint(rig, `${p}_lowleg`).sub(joint(rig, `${p}_foot`));
    const foot = joint(rig, `${p}_ball`)
      .sub(joint(rig, `${p}_foot`))
      .setY(0)
      .normalize();
    return toDegrees(Math.atan2(shin.dot(foot), shin.y) - rig.body.shankLean);
  });
  const chord = joint(rig, 'c_neck').sub(joint(rig, 'root'));
  const trunk = [toDegrees(Math.atan2(Math.hypot(chord.x, chord.z), chord.y))];
  const neck = [toDegrees(headYaw(rig) - chestYaw(rig))];
  return { knee, elbow, ankle, trunk, neck };
}

describe('rider stance', () => {
  const rig = createRig();
  const all = stances();

  it('keeps both feet fixed in the bindings through the whole flight', () => {
    rig.pose(all[0]);
    const reference = SIDES.flatMap((side) =>
      FOOT_JOINTS.map((name) => joint(rig, `${PREFIX[side]}_${name}`)),
    );
    let drift = 0;
    all.forEach((stance) => {
      rig.pose(stance);
      SIDES.flatMap((side) => FOOT_JOINTS.map((name) => `${PREFIX[side]}_${name}`)).forEach(
        (name, index) => {
          drift = Math.max(drift, joint(rig, name).distanceTo(reference[index]));
        },
      );
    });
    expect(drift * 1000).toBeLessThan(MAX_DRIFT_MM);
  });

  it('meets the leg and arm targets', () => {
    let error = 0;
    all.forEach((stance) => {
      const pose = rig.pose(stance);
      SIDES.forEach((side) => {
        const p = PREFIX[side];
        const leg = pose.legs[side];
        const arm = pose.rig.arms[side];
        error = Math.max(
          error,
          joint(rig, `${p}_upleg`).distanceTo(leg.hip),
          joint(rig, `${p}_lowleg`).distanceTo(leg.knee),
          joint(rig, `${p}_foot`).distanceTo(leg.ankle),
          joint(rig, `${p}_wrist`).distanceTo(arm.wrist),
        );
      });
    });
    expect(error * 1000).toBeLessThan(MAX_TARGET_MM);
  });

  it('stands the soles on the bindings', () => {
    rig.pose(all[0]);
    const { positions, vertexCount } = rig.figure;
    let lowest = Infinity;
    for (let v = 0; v < vertexCount; v++) lowest = Math.min(lowest, positions[v * 3 + 1]);
    expect(Math.abs(lowest - RIDER.soleY - BOOT_SOLE_M)).toBeLessThan(SOLE_TOLERANCE_M);
  });

  it('keeps every joint angle in a natural range', () => {
    const seen = Object.fromEntries(
      Object.keys(RANGES).map((key) => [key, [Infinity, -Infinity]]),
    ) as Record<keyof typeof RANGES, [number, number]>;
    all.forEach((stance) => {
      rig.pose(stance);
      Object.entries(readAngles(rig)).forEach(([key, values]) => {
        const span = seen[key as keyof typeof RANGES];
        span[0] = Math.min(span[0], ...values);
        span[1] = Math.max(span[1], ...values);
      });
    });
    Object.entries(RANGES).forEach(([key, [low, high]]) => {
      const [min, max] = seen[key as keyof typeof RANGES];
      expect(min, key).toBeGreaterThanOrEqual(low);
      expect(max, key).toBeLessThanOrEqual(high);
    });
  });

  it('keeps moving through the flight without a jerk', () => {
    MOTORS_CHOICES.forEach((motors) => {
      const path: Vector3[] = [];
      for (let t = 0; t <= CYCLE_SECONDS; t += FRAME_S) {
        path.push(rig.pose(flightAt(t, 75, motors).stance).rig.arms.left.wrist.clone());
      }
      const fastest = Math.max(
        ...path.slice(1).map((point, index) => point.distanceTo(path[index]) / FRAME_S),
      );
      expect(fastest).toBeLessThan(MAX_WRIST_MS);
      const window = Math.round(6 / FRAME_S);
      for (let from = 0; from + window < path.length; from += window) {
        const part = path.slice(from, from + window);
        const range = Math.max(...part.map((point) => point.distanceTo(part[0])));
        expect(range).toBeGreaterThan(MIN_WRIST_RANGE_M);
      }
    });
  }, 30_000);
});
