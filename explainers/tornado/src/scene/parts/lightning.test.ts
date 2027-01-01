import { describe, expect, it } from 'vitest';
import { RIDE_TOTAL_S } from '../../model';
import { flashAt, rideFlashAt } from './lightning';

const STEP_S = 0.02;
const WATCHED_S = 300;

function risesOf(strengths: readonly number[]): readonly number[] {
  return strengths.flatMap((strength, n) =>
    strength > 0.2 && (strengths[n - 1] ?? 0) <= 0.2 ? [n * STEP_S] : [],
  );
}

function mostInASecond(strengths: readonly number[]): number {
  const rises = risesOf(strengths);
  return Math.max(
    ...rises.map((rise) => rises.filter((other) => other >= rise && other < rise + 1).length),
  );
}

describe('flashAt', () => {
  const strengths = Array.from(
    { length: WATCHED_S / STEP_S },
    (_, n) => flashAt(n * STEP_S).strength,
  );

  it('stays dark most of the time and never passes full strength', () => {
    const lit = strengths.filter((strength) => strength > 0.05);
    expect(lit.length / strengths.length).toBeLessThan(0.25);
    expect(Math.max(...strengths)).toBeLessThanOrEqual(1);
  });

  it('never flickers more than twice in a second', () => {
    expect(mostInASecond(strengths)).toBeLessThan(3);
    expect(risesOf(strengths).length).toBeGreaterThan(WATCHED_S / 10);
  });
});

describe('rideFlashAt', () => {
  const strengths = Array.from(
    { length: RIDE_TOTAL_S / STEP_S },
    (_, n) => rideFlashAt(n * STEP_S).strength,
  );

  it('flashes only on the way up the storm, and not more than twice in a second', () => {
    expect(risesOf(strengths).length).toBeGreaterThan(1);
    risesOf(strengths).forEach((rise) => expect(rise).toBeGreaterThan(7.5));
    expect(mostInASecond(strengths)).toBeLessThan(3);
  });
});
