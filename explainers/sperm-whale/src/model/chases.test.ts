import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import {
  BUZZ_MAX_S,
  BUZZ_MIN_S,
  CHASES,
  CHASE_COUNT,
  CHASE_ROLL_DEG,
  HUNT_ROLL_DEG,
  burstAt,
  buzzLengthS,
  chaseAt,
  chaseRollShare,
  inBuzz,
} from './chases';
import { rollAt } from './dive';
import { BUZZ_START_RANGE_M } from './physics';
import { PHASE_SECONDS } from './timeMap';

describe('chases', () => {
  it('has 18 chases inside the hunt, in order and apart', () => {
    expect(CHASES).toHaveLength(CHASE_COUNT);
    expect(CHASE_COUNT).toBeGreaterThanOrEqual(15);
    expect(CHASE_COUNT).toBeLessThanOrEqual(25);
    CHASES.forEach((chase, index) => {
      expect(chase.approachStartS).toBeGreaterThanOrEqual(PHASE_SECONDS.hunt.start);
      expect(chase.captureS).toBeLessThan(PHASE_SECONDS.hunt.end);
      if (index > 0) expect(chase.approachStartS).toBeGreaterThan(CHASES[index - 1].captureS + 20);
    });
  });

  it('keeps every buzz between about 6 and 12 seconds', () => {
    CHASES.forEach((chase) => {
      expect(buzzLengthS(chase.index)).toBeGreaterThanOrEqual(BUZZ_MIN_S);
      expect(buzzLengthS(chase.index)).toBeLessThanOrEqual(BUZZ_MAX_S);
    });
  });

  it('starts each buzz about 9 m from the squid and ends at the capture', () => {
    const chase = CHASES[3];
    expect(chaseAt(chase.buzzStartS - 1e-6)?.distanceM).toBeCloseTo(BUZZ_START_RANGE_M, 3);
    expect(chaseAt(chase.buzzStartS)?.stage).toBe('buzz');
    expect(chaseAt(chase.buzzStartS)?.distanceM).toBeCloseTo(BUZZ_START_RANGE_M, 6);
    expect(chaseAt(chase.captureS - 1e-6)?.distanceM).toBeCloseTo(0, 3);
    expect(chaseAt(chase.captureS)?.stage).toBe('recover');
  });

  it('closes the distance without ever growing', () => {
    const chase = CHASES[5];
    let last = Number.POSITIVE_INFINITY;
    for (let s = chase.approachStartS; s < chase.captureS; s += 0.25) {
      const distance = chaseAt(s)?.distanceM ?? Number.NaN;
      expect(distance).toBeLessThanOrEqual(last + 1e-9);
      last = distance;
    }
  });

  it('has no chase outside the hunt', () => {
    expect(chaseAt(0)).toBeNull();
    expect(chaseAt(PHASE_SECONDS.ascend.start + 10)).toBeNull();
    expect(chaseAt(CHASES[0].approachStartS - 1)).toBeNull();
  });

  it('knows when the buzz runs', () => {
    expect(inBuzz(CHASES[0].buzzStartS + 1)).toBe(true);
    expect(inBuzz(CHASES[0].approachStartS)).toBe(false);
  });

  it('bursts and rolls only around a chase', () => {
    expect(burstAt(PHASE_SECONDS.hunt.start)).toBe(0);
    expect(burstAt(CHASES[2].buzzStartS + 1)).toBe(1);
    expect(chaseRollShare(CHASES[2].buzzStartS + 5)).toBe(1);
    expect(chaseRollShare(CHASES[2].buzzStartS - 1)).toBe(0);
  });

  it('rolls to about 110 degrees on a chase and rests near 10 in the hunt', () => {
    const peak = toDegrees(rollAt(CHASES[4].buzzStartS + 4));
    expect(peak).toBeCloseTo(CHASE_ROLL_DEG, 0);
    const between = (CHASES[4].captureS + CHASES[5].approachStartS) / 2;
    expect(toDegrees(rollAt(between))).toBeCloseTo(HUNT_ROLL_DEG, 0);
    expect(rollAt(0)).toBe(0);
  });

  it('puts the squid ahead, alternating sides', () => {
    const a = chaseAt(CHASES[0].buzzStartS + 1);
    const b = chaseAt(CHASES[1].buzzStartS + 1);
    expect(Math.sign(a?.azimuthRad ?? 0)).not.toBe(Math.sign(b?.azimuthRad ?? 0));
  });
});
