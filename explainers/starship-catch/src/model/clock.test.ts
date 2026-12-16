import { describe, expect, it } from 'vitest';
import { clockAt, clockParts } from './clock';
import { CYCLE_SECONDS, MOMENTS } from './phases';

describe('mission clock', () => {
  it('pins both catches to Flight 16 planned times', () => {
    expect(clockAt(MOMENTS.caught)).toBe(389);
    expect(clockAt(MOMENTS.shipCaught)).toBe(81129);
    expect(clockParts(81129)).toEqual({ hours: 22, minutes: 32, seconds: 9 });
  });

  it('only runs forward and jumps hours in the orbit phase', () => {
    for (let phase = 0; phase < CYCLE_SECONDS; phase += 0.1)
      expect(clockAt(phase + 0.1)).toBeGreaterThan(clockAt(phase));
    expect(clockAt(71) - clockAt(68)).toBeGreaterThan(80000);
  });
});
