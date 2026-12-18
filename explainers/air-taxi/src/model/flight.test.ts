import { describe, expect, it } from 'vitest';
import { MOMENTS, flightAt } from './flight';
import { CRUISE_END_S, CRUISE_START_S, CYCLE_SECONDS } from './motion';
import {
  CRUISE_WORLD_LENGTH_M,
  WORLD_SPEED_PEAK,
  deckAt,
  screenSpeedAt,
  worldAlong,
  worldX,
} from './route';
import { YAW_TRIM_DEG } from './thrust';
import { CRUISE_WORLD_M, DECK_VDX_M, DECK_VMR_M, ROUTE_WORLD_M } from './scale';
import { EARLY_TILT_MAX_DEG, SINK_MAX_M } from './earlyTilt';

const STEP = 0.05;

const TILT_START_S = 16;

describe('flightAt', () => {
  it('lets the two lifts and the pad add up to the weight in normal flight', () => {
    for (let phase = 0; phase <= CYCLE_SECONDS; phase += 0.5) {
      const { forces } = flightAt(phase, 'allSix', 0);
      expect(forces.wing + forces.propUp + forces.ground).toBeCloseTo(1, 9);
      expect(forces.shortfall).toBeCloseTo(0, 9);
    }
  });

  it('points the propeller push along the pods while they carry weight', () => {
    const { forces, tilt } = flightAt(38, 'allSix', 0);
    expect((Math.atan2(forces.propUp, forces.propForward) * 180) / Math.PI).toBeCloseTo(tilt, 6);
  });

  it('estimates about 72 % on the wing at 61 knots', () => {
    expect(flightAt(50, 'allSix', 0).wingShare).toBeCloseTo(0.72, 1);
  });

  it('sinks gently and bounded when tilted early, and only in the departure', () => {
    const early = flightAt(38, 'allSix', 30);
    expect(early.tiltEffective).toBeCloseTo(flightAt(38, 'allSix', 0).tilt - 30, 6);
    expect(early.forces.heldUp).toBeLessThan(0.8);
    expect(early.sink).toBeGreaterThan(0);
    for (let phase = 16; phase <= 60; phase += 0.5) {
      const reading = flightAt(phase, 'allSix', EARLY_TILT_MAX_DEG);
      expect(reading.sink).toBeLessThanOrEqual(SINK_MAX_M);
      expect(reading.height).toBeGreaterThanOrEqual(0);
    }
    expect(flightAt(100, 'allSix', 30).sink).toBe(0);
    expect(flightAt(58, 'allSix', 30).forces.shortfall).toBeCloseTo(0, 9);
  });

  it('stops the chosen pair and loads the other four', () => {
    const reading = flightAt(10, 'twoStopped', 0);
    expect(reading.stopped).toEqual([false, true, false, false, false, true]);
    expect(reading.rpm[1]).toBe(0);
    expect(Math.max(...reading.rpm)).toBeGreaterThan(800);
    expect(reading.podTilt[0]).not.toBe(reading.podTilt[3]);
    expect(flightAt(80, 'twoStopped', 0).podTilt[0]).toBe(0);
  });
});

describe('route', () => {
  it('draws the cruise about six times shorter and ends at the Marina pad', () => {
    expect(Math.abs(CRUISE_WORLD_LENGTH_M - CRUISE_WORLD_M)).toBeLessThan(20);
    expect(worldX(CYCLE_SECONDS)).toBeCloseTo(ROUTE_WORLD_M, 6);
    expect(worldX(0)).toBe(0);
    expect(WORLD_SPEED_PEAK).toBeGreaterThan(5);
  });

  it('moves the aircraft without jumps and never backwards', () => {
    let previous = worldX(0);
    for (let phase = STEP; phase <= CYCLE_SECONDS; phase += STEP) {
      const now = worldX(phase);
      expect(now).toBeGreaterThanOrEqual(previous - 1e-6);
      expect(now - previous).toBeLessThan(30);
      previous = now;
    }
  });

  it('eases the on-screen speed in and out of the time-lapse', () => {
    const before = screenSpeedAt(CRUISE_START_S - 0.01);
    const after = screenSpeedAt(CRUISE_START_S + 0.05);
    expect(Math.abs(after - before)).toBeLessThan(5);
    expect(screenSpeedAt(CRUISE_START_S + 3)).toBeLessThan(
      screenSpeedAt((CRUISE_START_S + CRUISE_END_S) / 2) / 2,
    );
    expect(
      Math.abs(screenSpeedAt(CRUISE_END_S - 0.05) - screenSpeedAt(CRUISE_END_S + 0.01)),
    ).toBeLessThan(5);
  });

  it('maps real distances onto the same world positions as the flight', () => {
    [10, 40, 80, 82, 88, 120].forEach((phase) => {
      expect(worldAlong(flightAt(phase, 'allSix', 0).distance)).toBeCloseTo(worldX(phase), 0);
    });
  });

  it('eases the reference deck from the airport pad to the Marina pad', () => {
    expect(deckAt(0)).toBe(DECK_VDX_M);
    expect(deckAt(CYCLE_SECONDS)).toBe(DECK_VMR_M);
    expect(flightAt(0, 'allSix', 0).worldY).toBeCloseTo(DECK_VDX_M + 1.2, 6);
  });
});

describe('the pad under the aircraft', () => {
  it('carries what the propellers do not lift yet, with no shortfall', () => {
    [0, MOMENTS.liftOff / 2, MOMENTS.touchdown + 1].forEach((phase) => {
      const { forces } = flightAt(phase, 'allSix', 0);
      expect(forces.ground).toBeGreaterThan(0);
      expect(forces.ground + forces.propUp + forces.wing).toBeCloseTo(1, 5);
      expect(forces.shortfall).toBeCloseTo(0, 5);
    });
    expect(flightAt(TILT_START_S, 'allSix', 0).forces.ground).toBe(0);
  });

  it('keeps every pod between 0 and 90 degrees and the yaw trim balanced', () => {
    for (let second = 0; second <= CYCLE_SECONDS; second += 0.5) {
      (['allSix', 'twoStopped'] as const).forEach((set) => {
        flightAt(second, set, 0).podTilt.forEach((tilt) => {
          expect(tilt).toBeGreaterThanOrEqual(0);
          expect(tilt).toBeLessThanOrEqual(90);
        });
      });
    }
    const hover = flightAt(MOMENTS.liftOff + 4, 'twoStopped', 0).podTilt;
    expect(hover[0]).toBe(90);
    expect(hover[0] - hover[3]).toBeCloseTo(2 * YAW_TRIM_DEG, 6);
  });
});
