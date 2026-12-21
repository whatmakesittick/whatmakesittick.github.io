import { describe, expect, it } from 'vitest';
import type { RobotReading } from '../../../ids';
import { FIT_KEYS } from '../../../model/phases';
import { wakeOf, waveAt } from './paint';

const CHEST = 0;
const ANKLE = 1;

function readingAt(seconds: number, fitted = true): RobotReading {
  return { seconds, fit: { fitted } } as RobotReading;
}

describe('the new robot waking', () => {
  it('follows the scrubber second from the end of the knee flex to the head up', () => {
    expect(wakeOf(readingAt(FIT_KEYS.flexEnd))).toBe(0);
    expect(wakeOf(readingAt(FIT_KEYS.headUp))).toBe(1);
    expect(wakeOf(readingAt(FIT_KEYS.headLiftStart))).toBeGreaterThan(0);
    expect(wakeOf(readingAt(FIT_KEYS.flexStart))).toBe(0);
  });

  it('stays asleep when the part was never fitted', () => {
    expect(wakeOf(readingAt(FIT_KEYS.lightOn, false))).toBe(0);
  });

  it('runs from the chest outward and ends with every part awake', () => {
    const midway = wakeOf(readingAt(FIT_KEYS.headLiftStart));
    expect(waveAt(midway, CHEST)).toBeGreaterThan(waveAt(midway, ANKLE));
    expect(waveAt(1, CHEST)).toBe(1);
    expect(waveAt(1, ANKLE)).toBe(1);
    expect(waveAt(0, CHEST)).toBe(0);
  });
});
