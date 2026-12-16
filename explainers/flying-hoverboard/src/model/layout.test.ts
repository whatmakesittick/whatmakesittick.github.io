import { describe, expect, it } from 'vitest';
import { MOTOR_IDS } from '../ids';
import { PROP_RADIUS_M } from './constants';
import { LANDING_X } from './flight';
import {
  BOARD,
  GORGE,
  LEG_POSITIONS,
  MOTORS,
  PADS,
  SPIN_SIGNS,
  WATER_Y,
  comHeight,
  surfaceAt,
  terrainHeightAt,
} from './layout';

const TIP_CLEARANCE_M = 0.1;
const LEG_CLEARANCE_M = 0.03;

describe('layout', () => {
  it('keeps every propeller clear of every other one', () => {
    MOTORS.forEach((a, i) =>
      MOTORS.slice(i + 1).forEach((b) =>
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(
          2 * PROP_RADIUS_M + TIP_CLEARANCE_M,
        ),
      ),
    );
  });

  it('keeps the legs out of the propeller discs', () => {
    LEG_POSITIONS.forEach(([x, z]) =>
      MOTORS.forEach((motor) =>
        expect(Math.hypot(motor.x - x, motor.z - z)).toBeGreaterThan(
          PROP_RADIUS_M + BOARD.legs.radius + LEG_CLEARANCE_M,
        ),
      ),
    );
    expect(BOARD.propY).toBeGreaterThan(0);
  });

  it('spins five motors each way with diagonal opposites matching', () => {
    expect(MOTORS.map((motor) => motor.id)).toEqual([...MOTOR_IDS]);
    expect(SPIN_SIGNS.reduce((sum, sign) => sum + sign, 0)).toBe(0);
    MOTORS.forEach((motor, index) => {
      const opposite = MOTORS.findIndex((other) => other.x === -motor.x && other.z === -motor.z);
      if (motor.z !== 0) expect(SPIN_SIGNS[opposite]).toBe(SPIN_SIGNS[index]);
    });
  });

  it('puts the centre of mass about 1.16 m above the leg tips for 130 kg', () => {
    expect(comHeight(75)).toBeCloseTo(1.16, 2);
    expect(comHeight(100)).toBeGreaterThan(comHeight(60));
  });

  it('flies over water between the pads and lands on the platform', () => {
    expect(PADS.landing.centre[0]).toBe(LANDING_X);
    expect(surfaceAt(0)).toBe('pad');
    expect(surfaceAt(100)).toBe('water');
    expect(surfaceAt(LANDING_X)).toBe('platform');
  });

  it('shapes the gorge with a tall cliff on the heel side and a terrace on the toe side', () => {
    expect(terrainHeightAt(100, 0)).toBe(GORGE.bedY);
    expect(terrainHeightAt(100, GORGE.halfWidth)).toBeCloseTo(WATER_Y, 6);
    expect(terrainHeightAt(100, -GORGE.heelCliffTop)).toBeCloseTo(GORGE.heelCliffHeight, 6);
    expect(terrainHeightAt(100, 55)).toBeCloseTo(GORGE.toeTerraceY, 6);
    expect(terrainHeightAt(100, GORGE.toeSlopeEnd)).toBeCloseTo(GORGE.toeSlopeTop, 6);
  });
});
