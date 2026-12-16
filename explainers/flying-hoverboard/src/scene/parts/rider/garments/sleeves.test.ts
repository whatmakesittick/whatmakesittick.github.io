import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { Figure } from '@core/figure';
import { RestFrame } from '@core/figure/body/restFrame';
import type { Side } from '@core/figure/retarget';
import type { Steps } from '@core/scene/pacing';
import { CYCLE_SECONDS, flightAt } from '../../../../model/flight';
import { decodeRider } from '../figure/decode';
import { riderData } from '../figure/rider.data';
import { gloveSteps } from '../gear/glove';
import { PREFIX, SIDES } from '../stance/measure';
import { RiderRig } from '../stance/riderRig';
import { riderFields } from './fields';
import { jacketMesh, jacketSteps } from './jacket';

const STEP_S = 8;
const RING_M = 0.02;
const MAX_OFF_AXIS_M = 0.015;

function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

function joint(figure: Figure, name: string): Vector3 {
  return new Vector3().fromArray(figure.jointPositions, figure.jointIndex(name) * 3);
}

function offAxis(figure: Figure, geometry: BufferGeometry, side: Side): number {
  const wrist = joint(figure, `${PREFIX[side]}_wrist`);
  const axis = wrist
    .clone()
    .sub(joint(figure, `${PREFIX[side]}_lowarm`))
    .normalize();
  const positions = geometry.getAttribute('position');
  const ring = new Vector3();
  const point = new Vector3();
  let count = 0;
  for (let v = 0; v < positions.count; v++) {
    point.fromBufferAttribute(positions, v).sub(wrist);
    const along = point.dot(axis);
    if (along > 0 || along < -RING_M || point.length() > 0.15) continue;
    ring.add(point.addScaledVector(axis, -along));
    count += 1;
  }
  return count === 0 ? Infinity : ring.length() / count;
}

describe('sleeves and gloves', () => {
  it('stay around the wrists for the whole flight', () => {
    const figure = decodeRider(riderData);
    const frame = new RestFrame(figure);
    const rig = new RiderRig(figure, frame);
    const fields = riderFields(figure, frame);
    const jacket = jacketMesh(figure, finish(jacketSteps(figure, frame, fields)), fields);
    const { cuffs } = finish(gloveSteps(figure, fields));
    const worst = { jacket: 0, cuffs: 0 };
    for (let t = 0; t <= CYCLE_SECONDS; t += STEP_S) {
      rig.pose(flightAt(t, 75, 'all').stance);
      jacket.update();
      cuffs.update();
      SIDES.forEach((side) => {
        worst.jacket = Math.max(worst.jacket, offAxis(figure, jacket.geometry, side));
        worst.cuffs = Math.max(worst.cuffs, offAxis(figure, cuffs.geometry, side));
      });
    }
    expect(worst.jacket).toBeLessThan(MAX_OFF_AXIS_M);
    expect(worst.cuffs).toBeLessThan(MAX_OFF_AXIS_M);
  });
});
