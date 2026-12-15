import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { PROP_RADIUS_M } from '../../../model/constants';
import { MOTORS, PROP_Y } from '../../../model/layout';
import { FLOW } from './constants';
import { LINE_SAMPLES, flowLine, traceLine } from './streamlines';
import type { FlowInput } from './streamlines';

const HOVER_HEIGHT = 3;
const INDUCED = 13;
const XYZ = 3;
const { inflow, wake } = FLOW.samples;

function input(speed: number, tilt = 0): FlowInput {
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -tilt);
  const board = new Matrix4().compose(new Vector3(0, HOVER_HEIGHT, 0), turn, new Vector3(1, 1, 1));
  return { board, surfaceY: 0, speed, centre: [0, 0], induced: MOTORS.map(() => INDUCED) };
}

function sample(positions: Float32Array, index: number): Vector3 {
  return new Vector3().fromArray(positions, index * XYZ);
}

describe('airflow streamlines', () => {
  const motor = 4;
  const axis = new Vector3(MOTORS[motor].x, 0, MOTORS[motor].z);
  const line = traceLine(input(0), motor, 0, flowLine());

  it('comes in from above the disc and speeds up through it', () => {
    expect(sample(line.positions, 0).y).toBeGreaterThan(HOVER_HEIGHT + PROP_Y + 0.5);
    const disc = sample(line.positions, inflow);
    expect(disc.y).toBeCloseTo(HOVER_HEIGHT + PROP_Y, 5);
    expect(line.speeds[inflow]).toBeCloseTo(INDUCED, 5);
    expect(line.speeds[inflow + wake - 1]).toBeGreaterThan(1.8 * INDUCED);
    expect(line.speeds[0]).toBeLessThan(0.2 * INDUCED);
  });

  it('contracts the wake to about 0.71 of the disc line radius', () => {
    const reachAt = (index: number) => sample(line.positions, index).setY(0).distanceTo(axis);
    const disc = reachAt(inflow);
    expect(disc).toBeCloseTo(PROP_RADIUS_M * FLOW.discShare, 5);
    expect(reachAt(inflow + wake - 1) / disc).toBeCloseTo(Math.SQRT1_2, 1);
  });

  it('reaches the surface and turns outwards', () => {
    const end = sample(line.positions, LINE_SAMPLES - 1);
    const wakeEnd = sample(line.positions, inflow + wake - 1);
    expect(end.y).toBeLessThan(FLOW.skim + FLOW.wallRise + 0.01);
    expect(Math.hypot(end.x, end.z)).toBeGreaterThan(Math.hypot(wakeEnd.x, wakeEnd.z) + 1);
    for (let index = 1; index < LINE_SAMPLES; index++) {
      expect(line.times[index]).toBeGreaterThan(line.times[index - 1]);
    }
  });

  it('streams the wake back in the cruise', () => {
    const cruise = traceLine(input(8, 0.03), motor, 0, flowLine());
    const disc = sample(cruise.positions, inflow);
    expect(sample(cruise.positions, inflow + wake - 1).x).toBeLessThan(disc.x - 0.5);
    expect(sample(cruise.positions, 0).x).toBeGreaterThan(disc.x);
  });
});
