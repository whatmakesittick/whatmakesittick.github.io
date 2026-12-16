import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MOTOR_STOP_S, MOTORS, SPIN_DOWN_S, STOPPED_MOTOR } from '../../../../model';
import { propellerGeometry } from './blade';
import { REST_ANGLES } from './index';
import { GHOST_REV_S, bladeLead, crispAngles, ghostRate, turnSign } from './spin';

const UP = new Vector3(0, 1, 0);
const SMALL_TURN = 0.1;

function sweptTip(index: number): Vector3 {
  return new Vector3(1, 0, 0).applyAxisAngle(UP, turnSign(index) * SMALL_TURN);
}

describe('propeller spin', () => {
  it('turns clockwise seen from above as a negative rotation about +y', () => {
    MOTORS.forEach((motor, index) => {
      const clockwise = motor.spin === 'cw';
      expect(turnSign(index)).toBe(clockwise ? -1 : 1);
      expect(Math.sign(sweptTip(index).z)).toBe(clockwise ? 1 : -1);
    });
  });

  it('raises the leading edge on the side the blade moves toward', () => {
    MOTORS.forEach((_, index) => {
      const lead = bladeLead(index);
      const position = propellerGeometry(lead).getAttribute('position');
      let top = { y: -Infinity, z: 0 };
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        const x = position.getX(vertex);
        if (x < 0.08 || x > 0.12) continue;
        if (position.getY(vertex) > top.y)
          top = { y: position.getY(vertex), z: position.getZ(vertex) };
      }
      expect(Math.sign(top.z)).toBe(Math.sign(sweptTip(index).z));
    });
  });

  it('rests at the arm angle at the start and turns the true way during spin-up', () => {
    const indices = MOTORS.map((_, index) => index);
    const start = crispAngles(indices, REST_ANGLES, { phase: 0, riderKg: 75, motors: 'all' });
    const later = crispAngles(indices, REST_ANGLES, { phase: 0.05, riderKg: 75, motors: 'all' });
    indices.forEach((index) => {
      expect(start.get(index)).toBeCloseTo(REST_ANGLES[index], 6);
      const turned = (later.get(index) ?? 0) - REST_ANGLES[index];
      expect(Math.sign(turned)).toBe(turnSign(index));
    });
  });

  it('brings the stopped motor to rest crisp after the spin-down', () => {
    const moment = { riderKg: 75, motors: 'oneOut' as const };
    const after = MOTOR_STOP_S + SPIN_DOWN_S + 1;
    const settled = crispAngles([STOPPED_MOTOR], REST_ANGLES, { ...moment, phase: after });
    const closing = crispAngles([STOPPED_MOTOR], REST_ANGLES, {
      ...moment,
      phase: MOTOR_STOP_S + SPIN_DOWN_S - 0.1,
    });
    expect(settled.get(STOPPED_MOTOR)).toBe(REST_ANGLES[STOPPED_MOTOR]);
    const remaining = REST_ANGLES[STOPPED_MOTOR] - (closing.get(STOPPED_MOTOR) ?? 0);
    expect(Math.sign(remaining)).toBe(turnSign(STOPPED_MOTOR));
  });

  it('caps the ghost rate while keeping the true direction for the sign', () => {
    expect(ghostRate(100, 100, false)).toBeCloseTo(GHOST_REV_S, 6);
    expect(ghostRate(105, 100, false)).toBeGreaterThan(GHOST_REV_S);
    expect(ghostRate(2, 100, true)).toBe(2);
  });
});
