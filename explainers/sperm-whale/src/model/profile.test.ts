import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import {
  ASCENT_PITCH_DEG,
  ASCENT_RATE_MS,
  ASCENT_SPEED_MS,
  DESCENT_PITCH_DEG,
  DESCENT_RATE_MS,
  DESCENT_SPEED_MS,
  HUNT_END_DEPTH_M,
  HUNT_START_DEPTH_M,
  depthAt,
  pitchAt,
  speedAt,
  verticalSpeedAt,
} from './profile';
import { CYCLE_S, PHASE_SECONDS } from './timeMap';
import { deepestSeconds } from './moments';

const EPSILON = 1e-4;

describe('dive profile', () => {
  it('starts and ends at the surface', () => {
    expect(depthAt(0)).toBe(0);
    expect(depthAt(PHASE_SECONDS.descend.start)).toBeCloseTo(0, 6);
    expect(depthAt(CYCLE_S)).toBeCloseTo(0, 6);
  });

  it('reaches the hunting depths at the phase borders', () => {
    expect(depthAt(PHASE_SECONDS.hunt.start)).toBeCloseTo(HUNT_START_DEPTH_M, 6);
    expect(depthAt(PHASE_SECONDS.ascend.start)).toBeCloseTo(HUNT_END_DEPTH_M, 6);
  });

  it('has the deepest point near 850 m, deeper than the Burj Khalifa is tall', () => {
    const deepest = depthAt(deepestSeconds());
    expect(deepest).toBeGreaterThan(840);
    expect(deepest).toBeLessThan(860);
    expect(deepest).toBeGreaterThan(828);
  });

  it('keeps hunting between about 650 and 850 m', () => {
    for (let s = PHASE_SECONDS.hunt.start; s <= PHASE_SECONDS.hunt.end; s += 5) {
      expect(depthAt(s)).toBeGreaterThan(HUNT_START_DEPTH_M - 15);
      expect(depthAt(s)).toBeLessThan(860);
    }
  });

  it('descends at the sourced rate, speed and pitch', () => {
    expect(DESCENT_RATE_MS).toBeGreaterThan(1.1);
    expect(DESCENT_RATE_MS).toBeLessThan(1.3);
    expect(DESCENT_SPEED_MS).toBeGreaterThan(1.3);
    expect(DESCENT_SPEED_MS).toBeLessThan(1.65);
    expect(toDegrees(pitchAt(PHASE_SECONDS.descend.start + 200))).toBeCloseTo(
      -DESCENT_PITCH_DEG,
      3,
    );
  });

  it('ascends at the sourced rate, speed and pitch', () => {
    expect(ASCENT_RATE_MS).toBeGreaterThan(1.3);
    expect(ASCENT_RATE_MS).toBeLessThan(1.5);
    expect(ASCENT_SPEED_MS).toBeGreaterThan(1.4);
    expect(ASCENT_SPEED_MS).toBeLessThan(1.85);
    expect(toDegrees(pitchAt(PHASE_SECONDS.ascend.start + 200))).toBeCloseTo(ASCENT_PITCH_DEG, 3);
  });

  it('has no jump in depth, rate, speed or pitch anywhere', () => {
    for (let s = 0; s < CYCLE_S; s += 0.5) {
      expect(Math.abs(depthAt(s + 0.5) - depthAt(s))).toBeLessThan(1);
      expect(Math.abs(verticalSpeedAt(s + 0.5) - verticalSpeedAt(s))).toBeLessThan(0.2);
      expect(Math.abs(speedAt(s + 0.5) - speedAt(s))).toBeLessThan(0.2);
      expect(Math.abs(pitchAt(s + 0.5) - pitchAt(s))).toBeLessThan(0.35);
    }
  });

  it('is continuous at every phase border', () => {
    [
      PHASE_SECONDS.descend.start,
      PHASE_SECONDS.hunt.start,
      PHASE_SECONDS.ascend.start,
      CYCLE_S,
    ].forEach((border) => {
      expect(depthAt(border + EPSILON)).toBeCloseTo(depthAt(border - EPSILON), 3);
      expect(verticalSpeedAt(border + EPSILON)).toBeCloseTo(verticalSpeedAt(border - EPSILON), 3);
      expect(speedAt(border + EPSILON)).toBeCloseTo(speedAt(border - EPSILON), 3);
      expect(pitchAt(border + EPSILON)).toBeCloseTo(pitchAt(border - EPSILON), 3);
    });
  });

  it('matches the ends of the cycle so the loop closes in depth, speed and pitch', () => {
    expect(speedAt(CYCLE_S - EPSILON)).toBeCloseTo(speedAt(0), 3);
    expect(pitchAt(CYCLE_S - EPSILON)).toBeCloseTo(pitchAt(0), 3);
  });
});
